import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  EyeOff,
  FileAudio,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Fingerprint,
  Flame,
  Hand,
  History,
  Loader2,
  MicOff,
  Minus,
  Moon,
  Plus,
  QrCode,
  RotateCcw,
  ScanFace,
  ScanText,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import {
  CopySimple,
  Crop as PhCrop,
  DownloadSimple,
  EyeSlash,
  FilePdf,
  Files,
  LinkSimple,
  Receipt,
  ShareNetwork,
  Sparkle,
} from "@phosphor-icons/react";
import type { ExportOptions, MediaItem, ToolId, VersionLabel } from "../types";
import { optionSignature } from "../types";
import {
  buildPrivacyShareText,
  canShareFilesNatively,
  downloadBlob,
  formatBytes,
  type ExportFormat,
  type NamingMode,
  type TargetSizeKB,
} from "../engine/media";
import type { CleanProfile } from "../engine/cleaner";
import {
  buildVerificationWatermarkText,
  defaultKtpWatermarkText,
  isPhysicalDocumentTemplate,
  REDACT_EMOJIS,
  WATERMARK_PRESETS,
  type RedactBox,
  type RedactStyle,
  type RedactTemplateId,
} from "../engine/redact";
import {
  clampViewportTransform,
  IDENTITY_VIEWPORT,
  MAX_ZOOM,
  MIN_ZOOM,
  type ViewportTransform,
} from "../engine/viewport";
import { detectOriginSummary } from "../engine/brands";
import { inspectUrlSafety, redactSensitiveText } from "../engine/textclean";
import type { OriginTrustReport } from "../engine/originGuard";
import { integrityOf } from "../inspection";
import { LangToggle, useI18n } from "../i18n";
import { BrandChip, BrandLogoMark, OriginCard } from "./BrandChip";
import { MetadataHost } from "./MetadataHost";
import { RedactionCanvas } from "./RedactionCanvas";
import { SignaturePad } from "./SignaturePad";
import { ZoomPanStage } from "./ZoomPanStage";

interface WorkbenchProps {
  items: MediaItem[];
  selected: MediaItem;
  activeTool: ToolId;
  options: ExportOptions;
  dark: boolean;
  isTouch: boolean;
  watermarkRunning: boolean;
  redacting: boolean;
  originTrust: OriginTrustReport;
  onBack: () => void;
  onOpenHistory: () => void;
  onBurnSession: () => void;
  onDownloadAndBurn: () => void;
  autoBurnMinutes: 0 | 5 | 15;
  autoBurnLeftSec: number | null;
  onCycleAutoBurn: () => void;
  onToggleTheme: () => void;
  onAddFiles: () => void;
  onAddVideo: () => void;
  onSwitchTool: (tool: ToolId) => void;
  onSelectItem: (id: number) => void;
  onSelectVersion: (label: VersionLabel) => void;
  onUpdateOptions: (patch: Partial<ExportOptions>) => void;
  onChangeProfile: (profile: CleanProfile) => void;
  onApplyChanges: () => void;
  onApplyRedactions: (boxes: RedactBox[], watermarkText?: string, watermarkOpacity?: number) => Promise<void>;
  onAutoCropStraighten: (silent?: boolean) => Promise<{
    blob: Blob | null;
    changed: boolean;
    cropped: boolean;
    straightened: boolean;
    angleDeg: number;
  }>;
  onEnhanceDocScan: (look: "color" | "bw") => Promise<void>;
  onProcessBackground: (mode: "blur" | "transparent" | "red" | "blue") => Promise<void>;
  onStripPdfAnnotations: () => Promise<void>;
  onWatermarkPdf: (text: string, opacity?: number) => Promise<void>;
  onExtractPdfPages: (pageSpec: string) => Promise<void>;
  onRotatePdf: (angleDeg: 90 | 180 | 270) => Promise<void>;
  onSignPdf: (
    sigPngBlob: Blob,
    pageTarget: "last" | "first",
    corner: "bottom-right" | "bottom-center" | "bottom-left",
  ) => Promise<void>;
  onExportImageAsPdf: () => Promise<void>;
  onMergeQueueToPdf: () => Promise<void>;
  onAnonymizeVoice: (semitones: number) => Promise<void>;
  onDownload: () => void;
  onShareFile: () => void;
  onCopyResult: () => void;
  onCopyPrompt: (prompt: string) => void;
  onMetaApplied: (blob: Blob, doneText: string) => Promise<void>;
  onRunWatermark: () => void;
  onRemoveItem: (id: number) => void;
  onRestart: () => void;
  onToast: (msg: string) => void;
}

export function Workbench({
  items,
  selected,
  activeTool,
  options,
  dark,
  isTouch,
  watermarkRunning,
  redacting,
  originTrust,
  onBack,
  onOpenHistory,
  onBurnSession,
  onDownloadAndBurn,
  autoBurnMinutes,
  autoBurnLeftSec,
  onCycleAutoBurn,
  onToggleTheme,
  onAddFiles,
  onAddVideo,
  onSwitchTool,
  onSelectItem,
  onSelectVersion,
  onUpdateOptions,
  onChangeProfile,
  onApplyChanges,
  onApplyRedactions,
  onAutoCropStraighten,
  onEnhanceDocScan,
  onProcessBackground,
  onStripPdfAnnotations,
  onWatermarkPdf,
  onExtractPdfPages,
  onRotatePdf,
  onSignPdf,
  onExportImageAsPdf,
  onMergeQueueToPdf,
  onAnonymizeVoice,
  onDownload,
  onShareFile,
  onCopyResult,
  onCopyPrompt,
  onMetaApplied,
  onRunWatermark,
  onRemoveItem,
  onRestart,
  onToast,
}: WorkbenchProps) {
  const { isEn, t } = useI18n();
  const [comparing, setComparing] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [viewport, setViewport] = useState<ViewportTransform>(IDENTITY_VIEWPORT);
  const [panTool, setPanTool] = useState(false);
  const [spacePan, setSpacePan] = useState(false);
  const [multiTouchPinching, setMultiTouchPinching] = useState(false);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const [redactStyle, setRedactStyle] = useState<RedactStyle>("blur");
  const [redactEmoji, setRedactEmoji] = useState<string>(REDACT_EMOJIS[0]);
  const [redactStrength, setRedactStrength] = useState<number>(0.75);
  const [redactBoxes, setRedactBoxes] = useState<RedactBox[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [wmEnabled, setWmEnabled] = useState(false);
  const [wmText, setWmText] = useState<string>(() => defaultKtpWatermarkText());
  const [wmOpacity, setWmOpacity] = useState<number>(0.36);
  const [voicePitch, setVoicePitch] = useState<number>(-3.2);
  const [autoScanMode, setAutoScanMode] = useState<"all" | "face" | "body" | "qr" | "ocr" | "ocr-copy" | RedactTemplateId | null>(null);
  const [sensorTab, setSensorTab] = useState<"redact" | "scan" | "bg">("redact");
  const [ocrCopiedText, setOcrCopiedText] = useState<string>("");
  const [qrPayloads, setQrPayloads] = useState<string[]>([]);
  const [pdfTab, setPdfTab] = useState<"watermark" | "sign" | "pages">("watermark");
  const [pdfPageSpec, setPdfPageSpec] = useState<string>("1");
  const [sigPageTarget, setSigPageTarget] = useState<"last" | "first">("last");
  const [sigCorner, setSigCorner] = useState<"bottom-right" | "bottom-center" | "bottom-left">("bottom-right");

  const mergeablePdfCount = items.filter(it => it.kind === "pdf" || it.kind === "image").length;
  const batchImageCount = items.filter(it => it.kind === "image").length;

  const canNativeShare = canShareFilesNatively();

  const applySteppedZoom = (nextZoom: number) => {
    const stageEl = stageBoxRef.current;
    const imgEl = stageEl?.querySelector("#shellImg") as HTMLElement | null;
    const stageW = Math.max(1, stageEl?.clientWidth ?? 640);
    const stageH = Math.max(1, stageEl?.clientHeight ?? 480);
    const contentW = Math.max(1, imgEl?.offsetWidth ?? stageW * 0.8);
    const contentH = Math.max(1, imgEl?.offsetHeight ?? stageH * 0.8);
    setViewport(cur =>
      clampViewportTransform({ zoom: nextZoom, tx: cur.tx, ty: cur.ty }, stageW, stageH, contentW, contentH),
    );
  };

  /* Reset draft redaction boxes & viewport when switching selected file */
  useEffect(() => {
    setRedactBoxes([]);
    setSelectedBoxId(null);
    setWmEnabled(false);
    setSensorTab("redact");
    setOcrCopiedText("");
    setQrPayloads([]);
    setComparing(false);
    setViewport(IDENTITY_VIEWPORT);
    setPanTool(false);
    setSpacePan(false);
  }, [selected.id]);

  /* Standard canvas keyboard shortcuts (Space pan, +/-/0/1 zoom, H hand, ⌘Z undo, Del box) */
  useEffect(() => {
    if (selected.kind !== "image") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName)) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) setSpacePan(true);
        return;
      }
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setViewport(cur => {
          const stageEl = stageBoxRef.current;
          const imgEl = stageEl?.querySelector("#shellImg") as HTMLElement | null;
          return clampViewportTransform(
            { zoom: Math.min(MAX_ZOOM, cur.zoom * 1.25), tx: cur.tx, ty: cur.ty },
            Math.max(1, stageEl?.clientWidth ?? 640),
            Math.max(1, stageEl?.clientHeight ?? 480),
            Math.max(1, imgEl?.offsetWidth ?? 500),
            Math.max(1, imgEl?.offsetHeight ?? 400),
          );
        });
        return;
      }
      if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        setViewport(cur => {
          const stageEl = stageBoxRef.current;
          const imgEl = stageEl?.querySelector("#shellImg") as HTMLElement | null;
          return clampViewportTransform(
            { zoom: Math.max(MIN_ZOOM, cur.zoom / 1.25), tx: cur.tx, ty: cur.ty },
            Math.max(1, stageEl?.clientWidth ?? 640),
            Math.max(1, stageEl?.clientHeight ?? 480),
            Math.max(1, imgEl?.offsetWidth ?? 500),
            Math.max(1, imgEl?.offsetHeight ?? 400),
          );
        });
        return;
      }
      if (e.key === "0") {
        e.preventDefault();
        setViewport(IDENTITY_VIEWPORT);
        return;
      }
      if (e.key === "1") {
        e.preventDefault();
        setViewport(cur => (cur.zoom > 1.05 ? IDENTITY_VIEWPORT : { zoom: 2, tx: 0, ty: 0 }));
        return;
      }
      if (activeTool === "redact" && e.key.toLowerCase() === "h" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setPanTool(v => !v);
        return;
      }
      if (activeTool !== "redact") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && redactBoxes.length > 0) {
        e.preventDefault();
        setRedactBoxes(prev => prev.slice(0, -1));
        setSelectedBoxId(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedBoxId) {
        e.preventDefault();
        setRedactBoxes(prev => prev.filter(b => b.id !== selectedBoxId));
        setSelectedBoxId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePan(false);
    };
    const onWindowBlur = () => setSpacePan(false);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [activeTool, redactBoxes.length, selected.kind, selectedBoxId]);

  const curVersion =
    selected.versions.find(v => v.label === selected.currentVersion) ?? selected.versions[0];
  const isOriginal = selected.currentVersion === "Asli";
  const isWorking = selected.status === "cleaning" || watermarkRunning || redacting;
  const canCompare = selected.kind === "image" && activeTool !== "redact" && !isOriginal && !!curVersion;
  const displayUrl = curVersion ? curVersion.url : selected.origUrl;

  const sig = optionSignature(options);
  const settingsOutdated =
    activeTool === "clean" &&
    items.some(
      it =>
        it.kind === "image" &&
        ((it.currentVersion === "Bersih" && it.appliedSignature !== "" && it.appliedSignature !== sig) ||
          (it.alreadyClean &&
            (options.format !== "same" || options.targetSizeKB > 0 || options.profile === "deep"))),
    );

  const downloadableCount = items.filter(
    it => it.currentVersion !== "Asli" && it.versions.some(v => v.label === it.currentVersion),
  ).length;

  const canDownload = settingsOutdated || (!isOriginal && !!curVersion && selected.status !== "error");
  const canCopy =
    !isOriginal &&
    selected.kind === "image" &&
    !!curVersion &&
    typeof navigator !== "undefined" &&
    !!navigator.clipboard &&
    typeof ClipboardItem !== "undefined";

  const origScan = selected.origScan;
  const curScan = curVersion?.scan ?? origScan;
  const removedLabels: string[] = [];
  if (!isOriginal && origScan && curScan) {
    const remaining = new Set([...curScan.found, ...curScan.types]);
    for (const lbl of [...origScan.found, ...origScan.types]) {
      if (!remaining.has(lbl) && !removedLabels.includes(lbl)) removedLabels.push(lbl);
    }
  }

  const [voidHashes, setVoidHashes] = useState<{ orig: string; clean: string } | null>(null);
  useEffect(() => {
    if (isOriginal || !curVersion || selected.status !== "done") {
      setVoidHashes(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const { computeShortSha256 } = await import("../engine/receipt");
        const [orig, clean] = await Promise.all([
          computeShortSha256(selected.file),
          computeShortSha256(curVersion.blob),
        ]);
        if (active) setVoidHashes({ orig, clean });
      } catch {
        if (active) setVoidHashes(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [curVersion, isOriginal, selected.file, selected.id, selected.status]);

  const voidHexPreview = useMemo(() => {
    const mime = curVersion?.mime || selected.file.type || "image/jpeg";
    const ext =
      mime === "image/png" ? ".png"
      : mime === "image/webp" ? ".webp"
      : mime === "image/jpeg" ? ".jpg"
      : mime === "image/svg+xml" ? ".svg"
      : mime === "application/pdf" ? ".pdf"
      : mime === "audio/mpeg" ? ".mp3"
      : mime === "audio/wav" ? ".wav"
      : mime === "audio/mp4" ? ".m4a"
      : mime === "audio/flac" || mime === "audio/x-flac" ? ".flac"
      : mime === "video/mp4" ? ".mp4"
      : mime === "video/quicktime" ? ".mov"
      : (selected.file.name.match(/\.[^.]+$/)?.[0] ?? "");
    if (options.naming === "same") return selected.file.name;
    if (options.naming === "copy") {
      const base = selected.file.name.replace(/\.[^.]+$/, "");
      return `${base}-clean${ext}`;
    }
    const buf = new Uint8Array(5);
    if (typeof globalThis.crypto?.getRandomValues === "function") {
      globalThis.crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < 5; i++) buf[i] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(buf).map(b => b.toString(16).padStart(2, "0")).join("");
    return `${hex}${ext}`;
  }, [curVersion?.mime, options.naming, selected.file.name, selected.file.type, selected.id]);

  const beforeInsp = selected.origInspection;
  const curInsp = selected.currentInspection ?? beforeInsp;
  const beforeTraces = beforeInsp ? beforeInsp.traces.filter(t => t.kind !== "filename").length : 0;
  const afterTraces = curInsp ? curInsp.traces.filter(t => t.kind !== "filename").length : 0;
  const removedCount = !isOriginal
    ? Math.max(selected.docMeta?.removedFields?.length ?? 0, Math.max(0, beforeTraces - afterTraces))
    : 0;
  const bytesSaved = !isOriginal && curVersion ? Math.max(0, selected.file.size - curVersion.blob.size) : 0;
  const scoreBefore = beforeInsp?.privacyScore ?? 100;
  const scoreAfter = curInsp?.privacyScore ?? scoreBefore;
  const promptText = beforeInsp?.promptHint || origScan?.interesting[0] || "";
  const c2paInfo = beforeInsp?.c2paSummary ?? curInsp?.c2paSummary ?? null;
  const originSummary = detectOriginSummary(
    origScan,
    beforeInsp,
    isOriginal ? [...(origScan?.found ?? []), ...(origScan?.types ?? [])] : removedLabels,
  );
  const integrity =
    !isOriginal && beforeInsp && curInsp && curVersion
      ? integrityOf(beforeInsp, curInsp, curVersion.lossless)
      : null;

  const selectedIndex = Math.max(0, items.findIndex(i => i.id === selected.id));

  const applyQuickPreset = (preset: "lossless" | "social" | "max") => {
    if (preset === "lossless") {
      onUpdateOptions({ format: "same", quality: 95, naming: "copy", targetSizeKB: 0 });
      onChangeProfile("label");
      onToast("Preset Lossless dipilih ✓");
    } else if (preset === "social") {
      onUpdateOptions({ format: "image/webp", quality: 85, naming: "neutral", targetSizeKB: 500 });
      onChangeProfile("privacy");
      onToast("Preset WA / X Ringan (< 500 KB) dipilih ✓");
    } else {
      onUpdateOptions({ format: "image/jpeg", quality: 90, naming: "neutral", targetSizeKB: 0 });
      onChangeProfile("deep");
      onToast("Preset Privasi Maksimal dipilih ✓");
    }
  };

  const handleAutoFaces = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("face");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { detectFacesUniversal } = await import("../engine/autodetect");
      const { boxes, engine } = await detectFacesUniversal(srcBlob, redactStyle, redactEmoji);
      if (boxes.length === 0) {
        onToast("Tidak ada wajah terdeteksi, seret manual di atas gambar.");
      } else {
        setRedactBoxes(prev => [...prev, ...boxes]);
        onToast(`${boxes.length} wajah ditandai (${engine === "native" ? "native" : "lokal"}) · ketuk kotak untuk buka ✓`);
      }
    } catch {
      onToast("Deteksi wajah gagal, gunakan seret manual.");
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleAutoBody = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("body");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { detectExposedBodyNudeNet } = await import("../engine/nudenet");
      const { boxes, chestCount, genitalCount } = await detectExposedBodyNudeNet(
        srcBlob,
        redactStyle,
        redactEmoji,
        Math.max(0.85, redactStrength),
      );
      if (boxes.length === 0) {
        onToast(
          t(
            "Tidak ada puting atau genital terbuka terdeteksi. Seret langsung di foto jika perlu tutup manual.",
            "No exposed chest or intimate area detected. Drag directly on the photo to redact manually.",
          ),
        );
      } else {
        setRedactBoxes(prev => [...prev, ...boxes]);
        setSelectedBoxId(boxes[0]?.id ?? null);
        const parts: string[] = [];
        if (chestCount > 0) parts.push(t(`${chestCount} puting/dada`, `${chestCount} chest`));
        if (genitalCount > 0) parts.push(t(`${genitalCount} genital`, `${genitalCount} genital`));
        onToast(
          t(
            `${parts.join(" & ")} terdeteksi otomatis · geser kotak jika perlu pas ✓`,
            `${parts.join(" & ")} detected automatically · adjust box if needed ✓`,
          ),
        );
      }
    } catch {
      onToast(
        t(
          "Deteksi visual gagal dimuat, seret manual di atas foto.",
          "Visual detector failed to load, drag manually on the photo.",
        ),
      );
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleAutoQr = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("qr");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { detectQrCodesUniversal, decodeQrPayloadsUniversal } = await import("../engine/autodetect");
      const [boxes, decoded] = await Promise.all([
        detectQrCodesUniversal(srcBlob, redactStyle, redactEmoji),
        decodeQrPayloadsUniversal(srcBlob).catch(() => [] as string[]),
      ]);
      if (decoded.length > 0) setQrPayloads(decoded);
      if (boxes.length === 0) {
        onToast(t("Tidak ditemukan QR code pada gambar ini.", "No QR code found in this image."));
      } else {
        setRedactBoxes(prev => [...prev, ...boxes]);
        onToast(t(`${boxes.length} QR code ditandai untuk disensor ✓`, `${boxes.length} QR code(s) marked for redaction ✓`));
      }
    } catch {
      onToast(t("Gagal memeriksa QR code.", "Failed to scan QR code."));
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleDecodeQr = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("qr");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { decodeQrPayloadsUniversal } = await import("../engine/autodetect");
      const decoded = await decodeQrPayloadsUniversal(srcBlob);
      setQrPayloads(decoded);
      if (decoded.length === 0) {
        onToast(t("Tidak ada QR code yang terbaca di gambar ini.", "No readable QR code found."));
      } else {
        onToast(t(`${decoded.length} isi QR code berhasil dibaca secara offline ✓`, `Decoded ${decoded.length} QR payload(s) offline ✓`));
      }
    } catch {
      onToast(t("Gagal membaca isi QR code.", "Failed to decode QR code."));
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleAutoOcr = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("ocr");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { detectSensitiveTextOcr } = await import("../engine/autodetect");
      const boxes = await detectSensitiveTextOcr(srcBlob, redactStyle, redactEmoji);
      if (boxes.length === 0) {
        onToast("Tidak ditemukan NIK, nomor HP, email, atau plat nomor.");
      } else {
        setRedactBoxes(prev => [...prev, ...boxes]);
        onToast(`${boxes.length} teks sensitif ditandai · ketuk kotak untuk buka ✓`);
      }
    } catch {
      onToast("Gagal memindai teks sensitif.");
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleCopyOcrText = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("ocr-copy");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { extractPlainTextOcr } = await import("../engine/autodetect");
      const text = await extractPlainTextOcr(srcBlob);
      if (!text) {
        onToast("Tidak ada teks terbaca pada gambar ini.");
      } else {
        setOcrCopiedText(text);
        try {
          await navigator.clipboard.writeText(text);
          onToast("Teks dari gambar berhasil disalin lokal ✓");
        } catch {
          onToast("Teks dari gambar diekstrak lokal ✓");
        }
      }
    } catch {
      onToast("Gagal mengekstrak teks dari gambar.");
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleAutoScanAll = async () => {
    if (selected.kind !== "image") return;
    setAutoScanMode("all");
    try {
      const srcBlob = curVersion ? curVersion.blob : selected.file;
      const { detectAllSensitiveAuto } = await import("../engine/autodetect");
      const { boxes, counts } = await detectAllSensitiveAuto(srcBlob, redactStyle, redactEmoji, redactStrength);
      if (boxes.length === 0) {
        onToast("Tidak ditemukan wajah, QR, atau NIK/HP. Seret manual di atas gambar.");
      } else {
        setRedactBoxes(prev => [...prev, ...boxes]);
        setSelectedBoxId(null);
        const parts: string[] = [];
        if (counts.faces) parts.push(`${counts.faces} wajah`);
        if (counts.qr) parts.push(`${counts.qr} QR`);
        if (counts.text) parts.push(`${counts.text} teks`);
        onToast(`Otomatis menandai ${parts.join(", ")} · bisa digeser & resize ✓`);
      }
    } catch {
      onToast("Gagal memindai otomatis, gunakan seret manual.");
    } finally {
      setAutoScanMode(null);
    }
  };

  const applyRedactTemplate = async (tpl: RedactTemplateId) => {
    if (selected.kind !== "image") return;
    setAutoScanMode(tpl);
    try {
      /* Step 1: Physical documents get Auto-Crop & Auto-Straighten; phone screenshots stay full-frame */
      const prep = isPhysicalDocumentTemplate(tpl)
        ? await onAutoCropStraighten(true)
        : { blob: null as Blob | null, changed: false, cropped: false, straightened: false, angleDeg: 0 };
      const workingBlob = prep.blob ?? (curVersion ? curVersion.blob : selected.file);

      /* Step 2: Smart OCR/QR-anchored alignment */
      const { detectDocumentTemplateSmart } = await import("../engine/autodetect");
      const { boxes, anchored } = await detectDocumentTemplateSmart(
        workingBlob,
        tpl,
        redactStyle,
        redactEmoji,
        redactStrength,
      );
      setRedactBoxes(boxes);
      setSelectedBoxId(null);

      const labelMap: Record<RedactTemplateId, string> = {
        ktp: "e-KTP",
        card: "Kartu Bank",
        resi: "Resi Paket",
        transfer: "Bukti Transfer",
        chat: "Chat WA",
      };
      const steps: string[] = [];
      if (prep.cropped) steps.push("auto-crop");
      if (prep.straightened) steps.push(`luruskan ${Math.abs(prep.angleDeg)}°`);
      if (anchored) steps.push("pas OCR");
      const detail = steps.length > 0 ? ` (${steps.join(" + ")})` : "";
      onToast(`${labelMap[tpl]}${detail} siap · klik kotak untuk geser/resize jika perlu ✓`);
    } catch {
      onToast("Gagal menyiapkan template otomatis.");
    } finally {
      setAutoScanMode(null);
    }
  };

  const handleCommitRedactions = async () => {
    const activeWm = wmEnabled ? wmText.trim() : "";
    if (!redactBoxes.length && !activeWm) return;
    await onApplyRedactions(redactBoxes, activeWm, wmOpacity);
    setRedactBoxes([]);
    setSelectedBoxId(null);
    setWmEnabled(false);
  };

  return (
    <div id="panel-cleaner" className="motion-view min-h-dvh flex flex-col lg:h-dvh lg:overflow-hidden">
      {/* Top Command Bar */}
      <header
        id="editorTopBar"
        className="sticky top-0 z-40 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 border-b border-[var(--line)] glass-chrome px-3 sm:px-4 py-2 pt-[calc(8px+env(safe-area-inset-top))]"
      >
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            id="editorBackBtn"
            onClick={onBack}
            aria-label={t("Kembali ke beranda", "Back to home")}
            className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 sm:px-3 text-xs font-bold text-[var(--ink)] hover:border-[var(--brand)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("Beranda", "Home")}</span>
          </button>
          <div className="hidden sm:flex items-center gap-1.5 pl-1 text-[13.5px]">
            <img src="/assets/logo.svg" alt="" width={20} height={20} className="h-5 w-5 rounded-[5px]" />
            <strong className="font-extrabold tracking-[-0.03em]">Sirna</strong>
          </div>
        </div>

        {/* 4-Tool Segmented Rail (Liquid Glass WWDC 2026) */}
        <div
          id="toolBar"
          role="group"
          aria-label="Ganti alat"
          className="order-3 lg:order-2 grid w-full lg:w-auto grid-cols-4 lg:inline-flex items-center gap-1 rounded-full glass-pill p-1"
        >
          {(
            [
              { id: "clean", label: t("Bersihkan", "Clean"), icon: Sparkles, nonImgOk: true },
              { id: "redact", label: t("Sensor", "Redact"), icon: EyeOff, nonImgOk: false },
              { id: "meta", label: "Metadata", icon: SlidersHorizontal, nonImgOk: false },
              { id: "watermark", label: "Watermark", icon: Wand2, nonImgOk: false },
            ] as const
          ).map(tool => {
            const Icon = tool.icon;
            const disabled = selected.kind !== "image" && !tool.nonImgOk;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                data-tool-switch={tool.id}
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onSwitchTool(tool.id)}
                className={`relative inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-1.5 sm:px-3 text-[11px] sm:text-xs font-bold transition-colors truncate ${
                  active ? "text-[var(--brand)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="workbenchToolPill"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className="glass-pill-active absolute inset-0 rounded-full"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 hidden sm:inline h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10 truncate">{tool.label}</span>
              </button>
            );
          })}
        </div>

        <nav className="order-2 lg:order-3 flex items-center gap-1 sm:gap-1.5 shrink-0" aria-label={t("Aksi editor", "Editor actions")}>
          <LangToggle compact />
          <button
            type="button"
            id="editorHistoryBtn"
            onClick={onOpenHistory}
            aria-label={t("Lihat hasil terakhir", "View recent files")}
            className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 sm:px-3 text-xs font-bold text-[var(--ink)] hover:border-[var(--brand)]"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("Riwayat", "Recent")}</span>
          </button>
          <button
            type="button"
            id="autoBurnBtn"
            onClick={onCycleAutoBurn}
            aria-label={t("Timer Auto-Burn saat idle", "Idle Auto-Burn timer")}
            title={t("Auto-Burn saat idle: Mati / 5 menit / 15 menit", "Idle Auto-Burn: Off / 5m / 15m")}
            className={`inline-flex h-8 sm:h-9 items-center gap-1 rounded-full border px-2 telemetry-mono text-[11px] font-bold ${
              autoBurnMinutes > 0
                ? "border-[var(--clean)]/40 bg-[var(--clean-soft)] text-[var(--clean)]"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {autoBurnLeftSec !== null
                ? `${String(Math.floor(autoBurnLeftSec / 60)).padStart(2, "0")}:${String(autoBurnLeftSec % 60).padStart(2, "0")}`
                : autoBurnMinutes > 0
                  ? `${autoBurnMinutes}m`
                  : "Auto"}
            </span>
          </button>
          <button
            type="button"
            id="burnSessionBtn"
            onClick={onBurnSession}
            aria-label={t("Hanguskan semua file dan sesi ini sekarang", "Burn all files and wipe this session now")}
            title={t("Hanguskan sesi (2×Esc) — bersihkan RAM & riwayat", "Burn session (2×Esc) — wipe RAM & history")}
            className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 sm:px-2.5 text-xs font-bold text-[var(--danger)] hover:border-[var(--danger)] hover:bg-[var(--danger-soft)]"
          >
            <Flame className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t("Hanguskan", "Burn")}</span>
          </button>
          <button
            type="button"
            id="editorThemeBtn"
            onClick={onToggleTheme}
            aria-label={dark ? t("Ganti ke mode terang", "Switch to light mode") : t("Ganti ke mode gelap", "Switch to dark mode")}
            aria-pressed={dark}
            className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--brand)]"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            id="editorAddBtn"
            onClick={onAddFiles}
            aria-label={t("Tambah file", "Add files")}
            className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-full bg-[var(--ink)] px-2.5 sm:px-3 text-xs font-bold text-[var(--bg)] hover:opacity-88"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>File</span>
          </button>
        </nav>
      </header>

      {/* Spatial Workbench Grid */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] lg:overflow-hidden">
        {/* Left/Center Darkroom Matte Stage */}
        <section className="darkroom-matte flex flex-col gap-3 p-3 sm:p-5 lg:h-full lg:overflow-hidden min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <strong id="shellFileName" className="truncate text-[13px] font-bold" title={selected.file.name}>
                {selected.file.name}
              </strong>
              {items.length > 1 && (
                <span className="telemetry-mono shrink-0 text-xs font-semibold text-[var(--muted)]">
                  {selectedIndex + 1} / {items.length}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {canCompare && (
                <button
                  type="button"
                  id="shellCompare"
                  aria-pressed={comparing}
                  onClick={() =>
                    setComparing(v => {
                      const next = !v;
                      if (next) setViewport(IDENTITY_VIEWPORT);
                      return next;
                    })
                  }
                  className={`h-8 rounded-full px-3 text-xs font-bold transition-colors ${
                    comparing
                      ? "bg-[var(--brand)] text-[var(--brand-ink)] shadow-sm"
                      : "glass-pill text-[var(--ink)]"
                  }`}
                >
                  {comparing ? t("Selesai bandingkan", "Done comparing") : t("Bandingkan", "Compare")}
                </button>
              )}
            </div>
          </div>

          {/* Media Stage */}
          <div
            ref={stageBoxRef}
            className={`relative grid flex-1 min-h-[260px] place-items-center rounded-2xl ${
              selected.kind === "image" ? "overflow-hidden select-none" : "overflow-auto"
            }`}
          >
            {isWorking && (
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-2xl">
                <div className="scan-beam-bar" />
              </div>
            )}

            {selected.kind === "video" ? (
              <video
                src={displayUrl}
                muted
                playsInline
                controls
                preload="metadata"
                className="max-h-[min(62dvh,640px)] rounded-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,0.4)]"
              />
            ) : selected.kind === "audio" ? (
              <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 text-center shadow-lg">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <FileAudio className="h-7 w-7" />
                </div>
                <p className="mt-3 truncate text-sm font-extrabold">{selected.file.name}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {curVersion?.note || "Pembersihan metadata audio lossless (tanpa re-encode)."}
                </p>
                <audio controls src={displayUrl} className="mt-4 w-full" />
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Pilih nada samaran suara">
                  {(
                    [
                      { st: -4.2, label: "Berat" },
                      { st: -2.5, label: "Sedang" },
                      { st: 4.0, label: "Tinggi" },
                    ] as const
                  ).map(p => (
                    <button
                      key={p.label}
                      type="button"
                      aria-pressed={voicePitch === p.st}
                      onClick={() => setVoicePitch(p.st)}
                      className={`h-7 rounded-full border px-2.5 text-[11px] font-bold ${
                        voicePitch === p.st
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                          : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  id="anonymizeVoiceBtn"
                  disabled={redacting}
                  onClick={() => void onAnonymizeVoice(voicePitch)}
                  className="mt-2.5 inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-4 text-xs font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                >
                  <MicOff className="h-3.5 w-3.5" />
                  {redacting ? t("Menyamarkan suara…", "Disguising voice…") : t("Samarkan suara (anonim)", "Disguise voice (anonymous)")}
                </button>
                <p className="mt-2 text-[10.5px] leading-snug text-[var(--muted)]">
                  {t(
                    "4-tahap lokal: pitch + geser formant + filter ultrasonik 15,5 kHz. Menurunkan kenali-suara, namun bukan jaminan kebal analisis voiceprint biometrik canggih.",
                    "4-stage local pipeline: pitch + formant shift + 15.5 kHz ultrasonic filter. Reduces human recognition, not guaranteed against advanced biometric voiceprints.",
                  )}
                </p>
              </div>
            ) : selected.kind === "pdf" || selected.kind === "office" ? (
              <div className="my-auto w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 text-center shadow-lg">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  {selected.kind === "pdf" ? (
                    <FilePdf weight="duotone" className="h-6 w-6" />
                  ) : (
                    <FileSpreadsheet className="h-6 w-6" />
                  )}
                </div>
                <p className="mt-2 truncate text-sm font-extrabold">{selected.file.name}</p>
                {selected.docMeta?.pageCount && (
                  <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                    {selected.docMeta.pageCount} halaman · {formatBytes(curVersion?.blob.size ?? selected.file.size)}
                  </p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                  {curVersion?.note || "Metadata dokumen diproses 100% lokal di browser."}
                </p>
                {selected.docMeta?.removedFields && selected.docMeta.removedFields.length > 0 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1">
                    {selected.docMeta.removedFields.map(f => (
                      <span
                        key={f}
                        className="rounded-full bg-[var(--clean-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--clean)]"
                      >
                        − {f}
                      </span>
                    ))}
                  </div>
                )}
                {((selected.docMeta?.annotationCount ?? 0) > 0 || selected.docMeta?.hasEmbeddedFiles) && (
                  <div className="mt-3 rounded-xl border border-[var(--warn)]/30 bg-[var(--warn-soft)] p-2.5 text-left text-[11.5px] text-[var(--warn)]">
                    <strong className="flex items-center gap-1 font-bold">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Peringatan konten tersembunyi
                    </strong>
                    <p className="mt-0.5 leading-relaxed">
                      {(selected.docMeta?.annotationCount ?? 0) > 0
                        ? `Terdapat ${selected.docMeta?.annotationCount} anotasi/komentar di halaman PDF. `
                        : ""}
                      {selected.docMeta?.hasEmbeddedFiles
                        ? "PDF memuat lampiran tertanam (EmbeddedFiles). "
                        : ""}
                    </p>
                    {selected.kind === "pdf" && (selected.docMeta?.annotationCount ?? 0) > 0 && (
                      <button
                        type="button"
                        id="stripPdfAnnotBtn"
                        disabled={redacting}
                        onClick={() => void onStripPdfAnnotations()}
                        className="mt-2 inline-flex h-8 items-center justify-center rounded-lg bg-[var(--warn)] px-3 text-[11px] font-bold text-white hover:opacity-90"
                      >
                        {redacting ? "Menghapus anotasi…" : "Hapus semua anotasi & komentar"}
                      </button>
                    )}
                  </div>
                )}

                {selected.kind === "pdf" && (
                  <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-left flex flex-col gap-2.5">
                    <div
                      role="group"
                      aria-label="Alat PDF lokal"
                      className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-[var(--subtle)] p-0.5"
                    >
                      {(
                        [
                          { id: "watermark", label: "Watermark" },
                          { id: "sign", label: "Tanda Tangan" },
                          { id: "pages", label: "Pisah & Putar" },
                        ] as const
                      ).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          data-pdf-tab={tab.id}
                          aria-pressed={pdfTab === tab.id}
                          onClick={() => setPdfTab(tab.id)}
                          className={`relative h-7 rounded-lg text-[11px] font-bold transition-colors ${
                            pdfTab === tab.id ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          {pdfTab === tab.id && (
                            <motion.span
                              layoutId="pdfTabPill"
                              transition={{ type: "spring", stiffness: 480, damping: 34 }}
                              className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-xs"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      ))}
                    </div>

                    {pdfTab === "watermark" && (
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap gap-1">
                          {WATERMARK_PRESETS.slice(0, 4).map(pr => (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => setWmText(buildVerificationWatermarkText(pr.prefix))}
                              className="h-6 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 text-[10px] font-bold text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                            >
                              {pr.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={wmText}
                          onChange={e => setWmText(e.target.value)}
                          aria-label="Teks watermark PDF"
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink)]"
                        />
                        <button
                          type="button"
                          id="applyPdfWatermarkBtn"
                          disabled={redacting || !wmText.trim()}
                          onClick={() => void onWatermarkPdf(wmText, wmOpacity)}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 text-[11.5px] font-bold text-[var(--brand-ink)] hover:opacity-90"
                        >
                          {redacting ? "Menerapkan watermark…" : "Terapkan Watermark ke PDF"}
                        </button>
                      </div>
                    )}

                    {pdfTab === "sign" && (
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                          <div className="inline-flex items-center gap-1" role="group" aria-label="Halaman tanda tangan">
                            {(
                              [
                                { v: "last", l: "Hal. terakhir" },
                                { v: "first", l: "Hal. 1" },
                              ] as const
                            ).map(p => (
                              <button
                                key={p.v}
                                type="button"
                                aria-pressed={sigPageTarget === p.v}
                                onClick={() => setSigPageTarget(p.v)}
                                className={`h-6 rounded-md border px-2 font-bold ${
                                  sigPageTarget === p.v
                                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                                    : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"
                                }`}
                              >
                                {p.l}
                              </button>
                            ))}
                          </div>
                          <div className="inline-flex items-center gap-1" role="group" aria-label="Posisi tanda tangan">
                            {(
                              [
                                { v: "bottom-left", l: "Kiri" },
                                { v: "bottom-center", l: "Tengah" },
                                { v: "bottom-right", l: "Kanan" },
                              ] as const
                            ).map(c => (
                              <button
                                key={c.v}
                                type="button"
                                aria-pressed={sigCorner === c.v}
                                onClick={() => setSigCorner(c.v)}
                                className={`h-6 rounded-md border px-2 font-bold ${
                                  sigCorner === c.v
                                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                                    : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"
                                }`}
                              >
                                {c.l}
                              </button>
                            ))}
                          </div>
                        </div>
                        <SignaturePad
                          disabled={redacting}
                          onExportPng={png => onSignPdf(png, sigPageTarget, sigCorner)}
                        />
                      </div>
                    )}

                    {pdfTab === "pages" && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            id="pdfPageRangeInput"
                            type="text"
                            value={pdfPageSpec}
                            onChange={e => setPdfPageSpec(e.target.value)}
                            placeholder="Contoh: 1-3, 5"
                            aria-label="Rentang halaman PDF yang ingin diambil"
                            className="h-8 flex-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[11.5px] font-semibold text-[var(--ink)]"
                          />
                          <button
                            type="button"
                            id="extractPdfPagesBtn"
                            disabled={redacting || !pdfPageSpec.trim()}
                            onClick={() => void onExtractPdfPages(pdfPageSpec)}
                            className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-[var(--ink)] px-3 text-[11px] font-bold text-[var(--bg)] hover:opacity-90"
                          >
                            Ambil Halaman
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] font-semibold text-[var(--muted)]">Putar semua halaman:</span>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              id="rotatePdf90Btn"
                              disabled={redacting}
                              onClick={() => void onRotatePdf(90)}
                              className="h-7 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                            >
                              Putar 90° ↻
                            </button>
                            <button
                              type="button"
                              disabled={redacting}
                              onClick={() => void onRotatePdf(180)}
                              className="h-7 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                            >
                              180°
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : activeTool === "redact" ? (
              <ZoomPanStage
                transform={viewport}
                onChange={setViewport}
                panActive={panTool || spacePan}
                allowDoubleClickZoom={false}
                onMultiTouchChange={setMultiTouchPinching}
              >
                <RedactionCanvas
                  imageUrl={displayUrl}
                  imageName={selected.file.name}
                  style={redactStyle}
                  emoji={redactEmoji}
                  strength={redactStrength}
                  watermarkText={wmEnabled ? wmText : ""}
                  watermarkOpacity={wmOpacity}
                  boxes={redactBoxes}
                  selectedBoxId={selectedBoxId}
                  zoom={viewport.zoom}
                  panActive={panTool || spacePan}
                  multiTouchActive={multiTouchPinching}
                  onSelectBox={setSelectedBoxId}
                  onAddBox={box => setRedactBoxes(prev => [...prev, box])}
                  onUpdateBox={(id, patch) =>
                    setRedactBoxes(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)))
                  }
                  onRemoveBox={id => {
                    setRedactBoxes(prev => prev.filter(b => b.id !== id));
                    if (selectedBoxId === id) setSelectedBoxId(null);
                  }}
                />
              </ZoomPanStage>
            ) : (
              <ZoomPanStage
                transform={viewport}
                onChange={setViewport}
                panActive={spacePan || (viewport.zoom > 1.01 && !comparing)}
                allowDoubleClickZoom={!comparing}
              >
                <div className="relative inline-flex max-h-full max-w-full items-center justify-center">
                  <img
                    key={displayUrl}
                    id="shellImg"
                    src={displayUrl}
                    alt={`Pratinjau ${selected.file.name}`}
                    draggable={false}
                    className="motion-media block max-h-[min(62dvh,640px)] w-auto rounded-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,0.38)]"
                  />
                  {comparing && canCompare && (
                    <div className="absolute inset-0 z-10 overflow-hidden rounded-xl select-none">
                      <img
                        src={selected.origUrl}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                        style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                      />
                      <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white">
                        Asli
                      </span>
                      <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-[#158059]/90 px-2.5 py-1 text-[11px] font-bold text-white">
                        Hasil
                      </span>
                      <div
                        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow"
                        style={{ left: `${splitPct}%` }}
                      >
                        <span className="absolute top-1/2 left-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black/85 text-xs font-bold text-white">
                          ⇆
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={splitPct}
                        aria-label="Geser perbandingan Asli dan Hasil"
                        onChange={e => setSplitPct(Number(e.target.value))}
                        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                      />
                    </div>
                  )}
                </div>
              </ZoomPanStage>
            )}

            {/* Floating Canvas Zoom & Pan HUD (Preview & Sensor modes) */}
            {selected.kind === "image" && (
              <div
                id="canvasZoomHud"
                role="group"
                aria-label={t("Kontrol zoom dan geser kanvas", "Canvas zoom and pan controls")}
                onPointerDown={e => e.stopPropagation()}
                className="glass-pill absolute right-3 bottom-3 z-20 inline-flex items-center gap-0.5 rounded-full p-1 shadow-md"
              >
                <button
                  type="button"
                  id="zoomOutBtn"
                  disabled={viewport.zoom <= MIN_ZOOM + 0.01}
                  aria-label={t("Perkecil kanvas (-)", "Zoom out (-)")}
                  title={t("Perkecil (-)", "Zoom out (-)")}
                  onClick={() => applySteppedZoom(viewport.zoom / 1.25)}
                  className="grid h-7 w-7 place-items-center rounded-full text-[var(--ink)] transition-colors hover:bg-[var(--subtle)] disabled:opacity-35"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  id="zoomToggleBtn"
                  aria-pressed={viewport.zoom > MIN_ZOOM + 0.01}
                  title={t("Klik untuk Fit / 200% (pintasan: 0 / 1)", "Click to toggle Fit / 200% (shortcuts: 0 / 1)")}
                  onClick={() =>
                    viewport.zoom > MIN_ZOOM + 0.01 ? setViewport(IDENTITY_VIEWPORT) : applySteppedZoom(2)
                  }
                  className={`telemetry-mono h-7 min-w-[46px] rounded-full px-2 text-[11px] font-bold transition-colors ${
                    viewport.zoom > MIN_ZOOM + 0.01
                      ? "bg-[var(--brand)] text-[var(--brand-ink)]"
                      : "text-[var(--ink)] hover:bg-[var(--subtle)]"
                  }`}
                >
                  {viewport.zoom <= MIN_ZOOM + 0.01 ? "Fit" : `${Math.round(viewport.zoom * 100)}%`}
                </button>
                <button
                  type="button"
                  id="zoomInBtn"
                  disabled={viewport.zoom >= MAX_ZOOM - 0.01}
                  aria-label={t("Perbesar kanvas (+)", "Zoom in (+)")}
                  title={t("Perbesar (+)", "Zoom in (+)")}
                  onClick={() => applySteppedZoom(viewport.zoom * 1.25)}
                  className="grid h-7 w-7 place-items-center rounded-full text-[var(--ink)] transition-colors hover:bg-[var(--subtle)] disabled:opacity-35"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                {activeTool === "redact" && (
                  <>
                    <span className="mx-0.5 h-4 w-px bg-[var(--line)]" aria-hidden="true" />
                    <button
                      type="button"
                      id="panToolBtn"
                      aria-pressed={panTool || spacePan}
                      aria-label={t("Mode geser kanvas (Spasi / H)", "Pan canvas mode (Space / H)")}
                      title={t("Geser kanvas (tahan Spasi atau tekan H)", "Pan canvas (hold Space or press H)")}
                      onClick={() => setPanTool(v => !v)}
                      className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                        panTool || spacePan
                          ? "bg-[var(--brand)] text-[var(--brand-ink)] shadow-xs"
                          : "text-[var(--ink)] hover:bg-[var(--subtle)]"
                      }`}
                    >
                      <Hand className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Bottom Floating Liquid Glass Dock */}
          <div className="flex flex-col items-center justify-center gap-2">
            {items.length > 1 && (
              <div className="flex max-w-full items-center gap-1.5 overflow-x-auto p-1" role="group" aria-label="Antrean file">
                {items.map(it => {
                  const thumb = it.versions.find(v => v.label === it.currentVersion)?.url ?? it.origUrl;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => onSelectItem(it.id)}
                      aria-label={`Pilih ${it.file.name}`}
                      aria-pressed={it.id === selected.id}
                      className={`h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 bg-[var(--surface)] ${
                        it.id === selected.id ? "border-[var(--brand)]" : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      {it.kind === "video" ? (
                        <span className="grid h-full w-full place-items-center text-[var(--muted)]">
                          <Film className="h-4 w-4" />
                        </span>
                      ) : it.kind === "audio" ? (
                        <span className="grid h-full w-full place-items-center text-[var(--muted)]">
                          <FileAudio className="h-4 w-4" />
                        </span>
                      ) : it.kind === "pdf" || it.kind === "office" ? (
                        <span className="grid h-full w-full place-items-center text-[var(--muted)]">
                          <FileText className="h-4 w-4" />
                        </span>
                      ) : (
                        <img src={thumb} alt="" className="h-full w-full object-cover" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {selected.versions.length > 1 && (
              <div
                id="shellVersions"
                role="group"
                aria-label="Pilih versi untuk diunduh"
                className="glass-pill inline-flex flex-wrap items-center justify-center gap-1 rounded-full px-2 py-1"
              >
                <span className="px-1.5 text-[11px] font-semibold text-[var(--muted)]">{t("Versi:", "Version:")}</span>
                {selected.versions.map(v => {
                  const active = v.label === selected.currentVersion;
                  return (
                    <button
                      key={v.label}
                      type="button"
                      data-v={v.label}
                      aria-pressed={active}
                      onClick={() => {
                        setComparing(false);
                        onSelectVersion(v.label);
                      }}
                      className={`h-7 rounded-full px-3 text-xs font-bold transition-colors ${
                        active
                          ? "bg-[var(--ink)] text-[var(--bg)]"
                          : "text-[var(--ink)] hover:bg-[var(--subtle)]"
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="hidden lg:inline-flex items-center gap-2 text-[11px] font-medium text-[var(--muted)] opacity-75">
              {activeTool === "redact" ? (
                <>
                  <span>Seret di atas gambar untuk sensor</span>
                  <span>·</span>
                  <span><kbd className="rounded border border-[var(--line)] bg-[var(--surface)] px-1 text-[10px] font-bold text-[var(--ink)]">⌘Z</kbd> Undo</span>
                </>
              ) : (
                <>
                  <span><kbd className="rounded border border-[var(--line)] bg-[var(--surface)] px-1 text-[10px] font-bold text-[var(--ink)]">⌘S</kbd> Unduh</span>
                  <span>·</span>
                  <span><kbd className="rounded border border-[var(--line)] bg-[var(--surface)] px-1 text-[10px] font-bold text-[var(--ink)]">⌘C</kbd> Salin</span>
                  <span>·</span>
                  <span><kbd className="rounded border border-[var(--line)] bg-[var(--surface)] px-1 text-[10px] font-bold text-[var(--ink)]">⌘V</kbd> Tempel</span>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Right Zero-Scroll Precision Inspector */}
        <aside
          aria-label="Inspektor dan aksi"
          className="flex flex-col gap-3.5 [&>*]:shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 pb-[calc(24px+env(safe-area-inset-bottom))] lg:h-full lg:overflow-y-auto min-w-0 text-[12.5px]"
        >
          {/* Status Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {isWorking ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--brand)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {selected.statusNote || "Memproses…"}
              </span>
            ) : selected.status === "error" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--danger)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Perlu perhatian
              </span>
            ) : selected.alreadyClean && isOriginal ? (
              <span
                id="alreadyCleanBadge"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--clean-soft)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--clean)]"
              >
                <Check className="h-3.5 w-3.5" />
                {t("Sudah bersih · Aman dibagikan", "Already clean · Safe to share")}
              </span>
            ) : isOriginal ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${
                  selected.aiVerdict === "ai-detected"
                    ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                    : "bg-[var(--warn-soft)] text-[var(--warn)]"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {selected.aiVerdict === "ai-detected"
                  ? originSummary?.kind === "ai"
                    ? t(`Versi asli · Dari ${originSummary.displayName}`, `Original · From ${originSummary.displayName}`)
                    : t("Versi asli · Terdeteksi jejak AI", "Original · AI trace detected")
                  : selected.aiVerdict === "camera-c2pa"
                    ? t("Versi asli · Foto kamera asli (C2PA)", "Original · Verified camera photo (C2PA)")
                    : t("Versi asli · Ada info kamera & metadata", "Original · Camera info & metadata found")}
              </span>
            ) : curScan?.hasAI ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--warn-soft)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--warn)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                {t("Masih ada penanda AI", "AI markers remain")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--clean-soft)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--clean)]">
                <Check className="h-3.5 w-3.5" />
                {selected.aiVerdict === "ai-detected"
                  ? originSummary?.kind === "ai"
                    ? t(`Jejak ${originSummary.displayName} dibersihkan`, `${originSummary.displayName} traces removed`)
                    : t("Jejak AI dibersihkan", "AI traces removed")
                  : t("Aman dibagikan · 0 jejak tersisa", "Safe to share · 0 traces left")}
              </span>
            )}
            <span className="telemetry-mono text-xs font-semibold text-[var(--muted)]">
              {formatBytes(curVersion ? curVersion.blob.size : selected.file.size)}
            </span>
          </div>

          {selected.error && (
            <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)] font-medium">
              {selected.error}
            </div>
          )}

          {/* Compact 3-Cell Privacy Strip (Clean mode or non-image) */}
          {beforeInsp && (activeTool === "clean" || selected.kind !== "image") && (
            <div
              id="privacyReceipt"
              className="grid grid-cols-3 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg)]"
            >
              <div className="border-r border-[var(--line)] px-2.5 py-2">
                <span className="block text-[10px] font-semibold text-[var(--muted)]">
                  {t("Skor Privasi", "Privacy Score")}
                </span>
                <strong
                  className={`telemetry-mono text-[13px] font-extrabold ${
                    scoreAfter >= 85 ? "text-[var(--clean)]" : "text-[var(--brand)]"
                  }`}
                >
                  {!isOriginal && scoreBefore !== scoreAfter ? `${scoreBefore} → ${scoreAfter}` : scoreAfter}
                </strong>
              </div>
              <div className="border-r border-[var(--line)] px-2.5 py-2">
                <span className="block text-[10px] font-semibold text-[var(--muted)]">
                  {t("Jejak Dihapus", "Traces Removed")}
                </span>
                <strong className="telemetry-mono text-[13px] font-extrabold">
                  {removedCount} {t("jejak", "traces")}
                </strong>
              </div>
              <div className="px-2.5 py-2">
                <span className="block text-[10px] font-semibold text-[var(--muted)]">
                  {t("Ukuran File", "File Size")}
                </span>
                <strong className="telemetry-mono text-[13px] font-extrabold">
                  {bytesSaved > 0 ? `−${formatBytes(bytesSaved)}` : formatBytes(curVersion?.blob.size ?? selected.file.size)}
                </strong>
              </div>
            </div>
          )}

          {/* Live Forensic Diff Card (Filename & SHA-256 Proof) */}
          {selected.status === "done" && !isOriginal && curVersion && (
            <div
              id="voidDiffCard"
              className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2.5 flex flex-col gap-1.5 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-extrabold text-[var(--ink)]">
                  <Fingerprint className="h-3.5 w-3.5 text-[var(--clean)]" />
                  <span>{t("Bukti Forensik", "Forensic Diff")}</span>
                </span>
                {voidHashes && (
                  <span
                    className={`telemetry-mono rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                      voidHashes.orig !== voidHashes.clean
                        ? "bg-[var(--clean-soft)] text-[var(--clean)]"
                        : "bg-[var(--subtle)] text-[var(--muted)]"
                    }`}
                  >
                    {voidHashes.orig !== voidHashes.clean ? t("HASH TERPUTUS", "HASH BROKEN") : t("IDENTIK", "IDENTICAL")}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5">
                <span className="truncate line-through text-[var(--muted)]" title={selected.file.name}>
                  {selected.file.name}
                </span>
                <span className="telemetry-mono shrink-0 font-extrabold text-[var(--clean)]" title={voidHexPreview}>
                  → {voidHexPreview}
                </span>
              </div>
              {voidHashes && (
                <div className="flex items-center justify-between gap-2 px-0.5 telemetry-mono text-[10px] text-[var(--muted)]">
                  <span>SHA-256</span>
                  <span className="truncate font-semibold">
                    {voidHashes.orig} → <strong className="text-[var(--clean)]">{voidHashes.clean}</strong>
                  </span>
                </div>
              )}
              {removedLabels.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {removedLabels.slice(0, 4).map(lbl => (
                    <span
                      key={lbl}
                      className="rounded-md bg-[var(--subtle)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--muted)]"
                    >
                      ✕ {lbl}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Dominant Tactile Save / Share / Copy / PDF Action Dock */}
          {canDownload && (
            <div id="saveDock" className="flex flex-col gap-2">
              <button
                type="button"
                id="primaryBtn"
                disabled={isWorking}
                onClick={settingsOutdated ? onApplyChanges : onDownload}
                className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] px-4 text-[13.5px] font-bold ${
                  settingsOutdated ? "btn-brand-primary" : "btn-save-primary"
                }`}
              >
                {settingsOutdated ? (
                  <>
                    <Sparkle weight="duotone" className="h-[18px] w-[18px] shrink-0" />
                    <span>{t("Terapkan perubahan", "Apply changes")}</span>
                  </>
                ) : (
                  <>
                    <DownloadSimple weight="duotone" className="h-[18px] w-[18px] shrink-0" />
                    <span>
                      {downloadableCount >= 2
                        ? t(`Unduh semua (${downloadableCount} file)`, `Download all (${downloadableCount} files)`)
                        : t("Unduh hasil", "Download clean file")}
                    </span>
                  </>
                )}
              </button>

              {!settingsOutdated && (canNativeShare || canCopy || selected.kind === "image") && (
                <div className="flex items-center gap-1.5">
                  {canNativeShare && downloadableCount === 1 && (
                    <button
                      type="button"
                      id="shareFileBtn"
                      onClick={onShareFile}
                      title={t("Bagikan file bersih langsung ke WhatsApp, IG, X, atau AirDrop", "Share clean file directly to WhatsApp, IG, X, or AirDrop")}
                      aria-label={t("Bagikan file bersih", "Share clean file")}
                      className="btn-action-tile inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[12px] px-2.5 text-[11.5px] font-bold"
                    >
                      <ShareNetwork weight="duotone" className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                      <span>{t("Bagikan file", "Share file")}</span>
                    </button>
                  )}
                  {canCopy && (
                    <button
                      type="button"
                      id="copyResultBtn"
                      onClick={onCopyResult}
                      title={t("Salin gambar bersih (⌘C)", "Copy clean image (⌘C)")}
                      aria-label={t("Salin gambar bersih ke clipboard", "Copy clean image to clipboard")}
                      className="btn-action-tile inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[12px] px-2.5 text-[11.5px] font-bold"
                    >
                      <CopySimple weight="duotone" className="h-4 w-4 shrink-0 text-[var(--ink)]" />
                      <span>{t("Salin", "Copy")}</span>
                    </button>
                  )}
                  {selected.kind === "image" && (
                    <button
                      type="button"
                      id="exportImgPdfBtn"
                      disabled={isWorking}
                      onClick={() => void onExportImageAsPdf()}
                      title="Ekspor gambar bersih/bersensor ini langsung jadi PDF tanpa metadata"
                      className="btn-action-tile inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[12px] px-2.5 text-[11.5px] font-bold"
                    >
                      <FilePdf weight="duotone" className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                      <span>Jadi PDF</span>
                    </button>
                  )}
                </div>
              )}

              {!settingsOutdated && downloadableCount >= 1 && (
                <button
                  type="button"
                  id="downloadBurnBtn"
                  disabled={isWorking}
                  onClick={onDownloadAndBurn}
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[12px] border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 text-[11.5px] font-extrabold text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white transition-colors"
                >
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("Unduh & Hanguskan Sesi", "Download & Burn Session")}</span>
                </button>
              )}

              {!settingsOutdated && mergeablePdfCount >= 2 && (
                <button
                  type="button"
                  id="mergePdfBtn"
                  disabled={isWorking}
                  onClick={() => void onMergeQueueToPdf()}
                  title={t("Gabungkan semua PDF & gambar di antrean jadi 1 file PDF bersih (0 metadata)", "Merge all queued PDFs & images into 1 clean PDF")}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 text-[11.5px] font-extrabold text-[var(--brand)] hover:opacity-92"
                >
                  <Files weight="duotone" className="h-4 w-4 shrink-0" />
                  <span>
                    {t(`Gabung ${mergeablePdfCount} file jadi 1 PDF`, `Merge ${mergeablePdfCount} files into 1 PDF`)}
                  </span>
                </button>
              )}

              {!settingsOutdated && batchImageCount >= 2 && (
                <div id="batchCompressRow" className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => {
                      onUpdateOptions({ targetSizeKB: 200, format: "image/jpeg" });
                      onToast(t("Target batch < 200 KB (CPNS) dipilih. Klik Terapkan perubahan ✓", "Batch < 200 KB selected. Click Apply changes ✓"));
                    }}
                    className="btn-action-tile inline-flex h-8 items-center justify-center rounded-xl px-2 text-[11px] font-bold"
                  >
                    {t(`Batch < 200 KB (${batchImageCount})`, `Batch < 200 KB (${batchImageCount})`)}
                  </button>
                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => {
                      onUpdateOptions({ targetSizeKB: 500, format: "image/webp" });
                      onToast(t("Target batch < 500 KB (WA) dipilih. Klik Terapkan perubahan ✓", "Batch < 500 KB selected. Click Apply changes ✓"));
                    }}
                    className="btn-action-tile inline-flex h-8 items-center justify-center rounded-xl px-2 text-[11px] font-bold"
                  >
                    {t(`Batch < 500 KB (${batchImageCount})`, `Batch < 500 KB (${batchImageCount})`)}
                  </button>
                </div>
              )}

              {settingsOutdated && (
                <p className="text-[11px] font-semibold text-[var(--warn)]">
                  Format, kualitas, atau target ukuran berubah. Terapkan sebelum mengunduh.
                </p>
              )}
              {curVersion?.note && !settingsOutdated && (
                <p className="text-[11px] leading-relaxed text-[var(--muted)]">{curVersion.note}</p>
              )}
            </div>
          )}

          {/* Anonymous Social Share Bar with crisp inline brand icons (zero PII / no filename shared) */}
          {(activeTool === "clean" || selected.kind !== "image") &&
            selected.status === "done" &&
            (!isOriginal || selected.alreadyClean) &&
            !settingsOutdated && (
              <div
                id="socialShareBar"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--muted)]">
                  <ShareNetwork weight="duotone" className="h-3.5 w-3.5 text-[var(--brand)]" />
                  <span>{t("Bagikan skor", "Share score")}</span>
                </span>
                {(() => {
                  const summaryText = buildPrivacyShareText({
                    removedCount,
                    scoreBefore,
                    scoreAfter,
                    bytesSaved,
                    isAi: selected.aiVerdict === "ai-detected",
                  });
                  const encoded = encodeURIComponent(summaryText);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={`https://x.com/intent/tweet?text=${encoded}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Bagikan ringkasan privasi ke X"
                        title="Bagikan ke X"
                        className="btn-social-pill inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold hover:border-[var(--ink)]"
                      >
                        <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                        <span>X</span>
                      </a>
                      <a
                        href={`https://wa.me/?text=${encoded}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Bagikan ringkasan privasi ke WhatsApp"
                        title="Bagikan ke WhatsApp"
                        className="btn-social-pill inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold hover:border-[#25D366] hover:text-[#158059]"
                      >
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current text-[#25D366]" aria-hidden="true">
                          <path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.97.57 3.81 1.56 5.36L2 22l4.79-1.52A9.96 9.96 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2zm5.8 14.12c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.25.59.84 2.05.91 2.2.07.15.12.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.26 1.64 2.04 1.13 1 2.08 1.31 2.38 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.96.3.15.49.22.57.34.07.12.07.72-.17 1.4z" />
                        </svg>
                        <span>WA</span>
                      </a>
                      <a
                        href={`https://www.threads.net/intent/post?text=${encoded}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Bagikan ringkasan privasi ke Threads"
                        title="Bagikan ke Threads"
                        className="btn-social-pill inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        <span className="text-[12px] font-black leading-none" aria-hidden="true">@</span>
                        <span>Threads</span>
                      </a>
                      <button
                        type="button"
                        id="receiptCardBtn"
                        onClick={async () => {
                          const targetBlob = curVersion?.blob ?? selected.file;
                          try {
                            const { renderPrivacyReceiptPng } = await import("../engine/receipt");
                            const { blob, sha256 } = await renderPrivacyReceiptPng(targetBlob, {
                              scoreBefore,
                              scoreAfter,
                              removedCount,
                              bytesSaved,
                              outputSize: targetBlob.size,
                              removedLabels,
                              originName: originSummary?.displayName ?? null,
                              lang: isEn ? "en" : "id",
                              unofficialMirror: originTrust.status === "unofficial-mirror",
                            });
                            downloadBlob(blob, "clean-receipt.png");
                            onToast(
                              t(
                                `Kartu Bukti PNG diunduh ✓ (SHA-256: ${sha256})`,
                                `Privacy Receipt PNG saved ✓ (SHA-256: ${sha256})`,
                              ),
                            );
                          } catch {
                            onToast(t("Gagal membuat Kartu Bukti.", "Failed to generate Privacy Receipt."));
                          }
                        }}
                        aria-label={t("Unduh Kartu Bukti Privasi PNG (anonim + SHA-256)", "Download Anonymous Privacy Receipt PNG (with SHA-256)")}
                        title={t("Unduh Kartu Bukti Privasi PNG (0 PII, dengan SHA-256)", "Download Anonymous Privacy Receipt PNG (0 PII, with SHA-256)")}
                        className="btn-social-pill inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        <Receipt weight="duotone" className="h-3.5 w-3.5 text-[var(--brand)]" />
                        <span>{t("Kartu Bukti", "Receipt")}</span>
                      </button>
                      <button
                        type="button"
                        id="copyShareSummaryBtn"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(summaryText);
                            onToast(t("Ringkasan anonim disalin ✓ (tanpa nama file)", "Anonymous summary copied ✓ (no filename)"));
                          } catch {
                            onToast(t("Gagal menyalin ringkasan.", "Failed to copy summary."));
                          }
                        }}
                        aria-label={t("Salin ringkasan anonim", "Copy anonymous summary")}
                        title={t("Salin teks ringkasan anonim", "Copy anonymous summary text")}
                        className="btn-social-pill grid h-7 w-7 place-items-center rounded-full text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        <LinkSimple weight="duotone" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}

          {activeTool === "clean" && isOriginal && selected.alreadyClean && !settingsOutdated && (
            <div
              id="alreadyCleanNotice"
              className="rounded-xl border border-[var(--clean)]/25 bg-[var(--clean-soft)] p-3 text-[11.5px] leading-relaxed text-[var(--ink)]"
            >
              <strong className="block font-bold text-[var(--clean)]">
                Tidak perlu diproses ulang
              </strong>
              <p className="mt-0.5 text-[var(--muted)]">
                Tidak ditemukan penanda AI (C2PA/prompt) maupun metadata privasi tertanam di file ini.
                {selected.kind === "image"
                  ? " Kamu tetap bisa memakai Sensor, ubah format, atau Smart Compress jika diperlukan."
                  : ""}
              </p>
            </div>
          )}

          {activeTool === "clean" && isOriginal && !selected.alreadyClean && (
            <p className="text-xs text-[var(--muted)]">
              Sedang melihat versi asli. Pilih <strong>Bersih</strong> untuk mengunduh.
            </p>
          )}

          {/* Human-Readable Creator / AI Origin Card + Brand Logos (Clean mode) */}
          {activeTool === "clean" && originSummary && (!isOriginal ? removedLabels.length > 0 : true) ? (
            <OriginCard origin={originSummary} removed={!isOriginal} />
          ) : (
            <>
              {activeTool === "clean" && !isOriginal && removedLabels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--muted)]">Dihapus</span>
                  {removedLabels.slice(0, 4).map(lbl => (
                    <BrandChip key={lbl} label={lbl} removed />
                  ))}
                </div>
              )}

              {activeTool === "clean" && isOriginal && origScan && origScan.found.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--muted)]">Terdeteksi</span>
                  {origScan.found.slice(0, 3).map(lbl => (
                    <BrandChip key={lbl} label={lbl} />
                  ))}
                </div>
              )}
            </>
          )}

          {/* Prompt AI Extractor (1-Click Copy — Clean mode) */}
          {activeTool === "clean" && promptText && (
            <div id="promptCard" className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--muted)]">
                  <FileCode2 className="h-3.5 w-3.5" />
                  Prompt yang dipakai AI
                </span>
                <button
                  type="button"
                  id="copyPromptBtn"
                  onClick={() => onCopyPrompt(promptText)}
                  className="inline-flex h-6 items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                >
                  <Copy className="h-3 w-3" />
                  Salin
                </button>
              </div>
              <p className="line-clamp-2 text-[11.5px] leading-relaxed text-[var(--ink)]">{promptText}</p>
            </div>
          )}

          {/* Tool-Specific Controls */}
          {activeTool === "clean" && selected.kind === "image" && (
            <div id="settingsCard" className="flex flex-col gap-2.5 border-y border-[var(--line)] py-3">
              {/* 1-Row Segmented Profile with Spring Pill & Plain-Language Explanation */}
              <div className="flex flex-col gap-1.5">
                <div
                  role="group"
                  aria-label="Tingkat pembersihan"
                  className="grid grid-cols-3 gap-0.5 rounded-[11px] bg-[var(--subtle)] p-1"
                >
                  {(
                    [
                      { id: "label", label: t("Ringan", "Light") },
                      { id: "privacy", label: "Strip" },
                      { id: "deep", label: "Total" },
                    ] as const
                  ).map(p => (
                    <button
                      key={p.id}
                      type="button"
                      data-clean-profile={p.id}
                      aria-pressed={options.profile === p.id}
                      onClick={() => onChangeProfile(p.id)}
                      className={`relative h-8 rounded-lg text-xs font-bold transition-colors ${
                        options.profile === p.id
                          ? "text-[var(--ink)]"
                          : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {options.profile === p.id && (
                        <motion.span
                          layoutId="cleanProfilePill"
                          transition={{ type: "spring", stiffness: 500, damping: 36 }}
                          className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-xs"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{p.label}</span>
                    </button>
                  ))}
                </div>
                <p className="px-0.5 text-[11px] leading-snug text-[var(--muted)]">
                  {options.profile === "label"
                    ? t(
                        "Hapus label AI & C2PA saja. Kualitas piksel tidak tersentuh.",
                        "Strip AI labels & C2PA only. Pixels remain untouched.",
                      )
                    : options.profile === "privacy"
                      ? t(
                          "Lucuti GPS, kamera, EXIF, Motion Photo & atom moov tanpa re-encode.",
                          "Strip GPS, camera, EXIF, Motion Photo & moov atoms losslessly.",
                        )
                      : t(
                          "Mode Total: re-save piksel + ±1 LSB anti-stego, chunk ancillary PNG & flatten PDF.",
                          "Total mode: pixel re-save + ±1 LSB anti-stego, PNG ancillary strip & PDF flatten.",
                        )}
                </p>
              </div>

              {selected.file.size > 1.5 * 1024 * 1024 && options.targetSizeKB === 0 && (
                <button
                  type="button"
                  id="smartCompressSuggestBtn"
                  onClick={() => {
                    onUpdateOptions({ targetSizeKB: 500, format: "image/webp" });
                    onToast("Target < 500 KB (WebP) dipilih. Klik Terapkan perubahan ✓");
                  }}
                  className="inline-flex h-8 items-center justify-between gap-2 rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-2.5 text-[11px] font-bold text-[var(--brand)] hover:opacity-90"
                >
                  <span>File besar ({formatBytes(selected.file.size)}), kecilkan ke &lt; 500 KB?</span>
                  <span>Pilih</span>
                </button>
              )}

              <details id="advancedSettings" className="group">
                <summary className="flex h-9 cursor-pointer list-none items-center justify-between text-xs font-bold">
                  <span>{t("Atur ukuran, format & nama file", "Format, size & filename")}</span>
                  <span className="text-base text-[var(--brand)] transition-transform group-open:rotate-45">+</span>
                </summary>
                <div className="mt-2.5 flex flex-col gap-3 pb-1">
                  <div>
                    <span className="mb-1.5 block text-[11px] font-semibold text-[var(--muted)]">
                      {t("Pilihan cepat", "Quick presets")}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "lossless", label: t("Kualitas Asli", "Original Quality") },
                          { id: "social", label: t("Ringan (WA / X)", "Light (WA / X)") },
                          { id: "max", label: t("Privasi Penuh", "Max Privacy") },
                        ] as const
                      ).map(pr => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => applyQuickPreset(pr.id)}
                          className="h-7 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[11px] font-bold hover:border-[var(--brand)] hover:text-[var(--brand)]"
                        >
                          {pr.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Smart Compress Target Size (1-Click — Indonesian Portal Limits) */}
                  <div>
                    <span className="mb-1.5 block text-[11px] font-semibold text-[var(--muted)]">
                      {t("Target ukuran (SSCASN · WA · Lamaran)", "Target file size (Portal · Chat · Gov)")}
                    </span>
                    <div
                      role="group"
                      aria-label={t("Target ukuran file", "Target file size")}
                      className="grid grid-cols-4 gap-0.5 rounded-[10px] bg-[var(--subtle)] p-0.5"
                    >
                      {(
                        [
                          { v: 0, l: t("Asli", "Orig"), hint: t("Tanpa batas", "No limit") },
                          { v: 1024, l: "< 1 MB", hint: t("Portal Kerja", "Portal") },
                          { v: 500, l: "< 500 KB", hint: t("WA / Kampus", "Chat") },
                          { v: 200, l: "< 200 KB", hint: t("SSCASN / CPNS", "Gov/ID") },
                        ] as Array<{ v: TargetSizeKB; l: string; hint: string }>
                      ).map(tOpt => (
                        <button
                          key={tOpt.v}
                          type="button"
                          data-target-kb={tOpt.v}
                          title={tOpt.hint}
                          aria-pressed={options.targetSizeKB === tOpt.v}
                          onClick={() => onUpdateOptions({ targetSizeKB: tOpt.v })}
                          className={`flex h-10 flex-col items-center justify-center rounded-lg leading-tight ${
                            options.targetSizeKB === tOpt.v
                              ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                              : "text-[var(--muted)]"
                          }`}
                        >
                          <span className="text-[11px] font-bold">{tOpt.l}</span>
                          <span className="text-[9px] font-semibold opacity-75">{tOpt.hint.split(" ")[0]}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-[11px] font-semibold text-[var(--muted)]">
                      {t("Format hasil", "Output format")}
                    </span>
                    <div className="grid grid-cols-4 gap-0.5 rounded-[10px] bg-[var(--subtle)] p-0.5">
                      {(
                        [
                          { v: "same", l: t("Asli", "Same") },
                          { v: "image/jpeg", l: "JPG" },
                          { v: "image/png", l: "PNG" },
                          { v: "image/webp", l: "WebP" },
                        ] as Array<{ v: ExportFormat; l: string }>
                      ).map(f => (
                        <button
                          key={f.v}
                          type="button"
                          data-format={f.v}
                          aria-pressed={options.format === f.v}
                          onClick={() => onUpdateOptions({ format: f.v })}
                          className={`h-8 rounded-lg text-xs font-bold ${
                            options.format === f.v
                              ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                              : "text-[var(--muted)]"
                          }`}
                        >
                          {f.l}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <label htmlFor="qualityRange" className="font-semibold text-[var(--muted)]">
                        {t("Kualitas gambar", "Image quality")}
                      </label>
                      <span className="telemetry-mono font-extrabold text-[var(--brand)]">{options.quality}%</span>
                    </div>
                    <input
                      id="qualityRange"
                      type="range"
                      min={70}
                      max={100}
                      value={options.quality}
                      onChange={e => onUpdateOptions({ quality: Number(e.target.value) })}
                      className="w-full accent-[var(--brand)]"
                    />
                  </div>

                  <div>
                    <span className="mb-1.5 block text-[11px] font-semibold text-[var(--muted)]">
                      {t("Nama file hasil", "Output filename")}
                    </span>
                    <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-[var(--subtle)] p-0.5">
                      {(
                        [
                          { v: "copy", l: t("Akhiran -clean", "Add -clean") },
                          { v: "neutral", l: t("Acak Hex", "Random Hex") },
                          { v: "same", l: t("Tetap asli", "Keep original") },
                        ] as Array<{ v: NamingMode; l: string }>
                      ).map(n => (
                        <button
                          key={n.v}
                          type="button"
                          data-dl={n.v}
                          aria-pressed={options.naming === n.v}
                          onClick={() => onUpdateOptions({ naming: n.v })}
                          className={`h-8 rounded-lg text-[11px] font-bold ${
                            options.naming === n.v
                              ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                              : "text-[var(--muted)]"
                          }`}
                        >
                          {n.l}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </details>
            </div>
          )}

          {/* Visual Redaction, Document Scan & Pas Foto Controls (3 Clear Sub-Tabs) */}
          {activeTool === "redact" && selected.kind === "image" && (
            <div id="redactPanel" className="flex flex-col gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              {/* 3-Tab Task Switcher (Sensor | Scan & OCR | Pas Foto) */}
              <div
                id="sensorSubTabs"
                role="group"
                aria-label={t("Pilih alat sensor atau dokumen", "Choose redaction or document tool")}
                className="grid grid-cols-3 gap-0.5 rounded-[11px] bg-[var(--subtle)] p-1"
              >
                {(
                  [
                    { id: "redact", label: t("Sensor", "Redact") },
                    { id: "scan", label: "Scan & OCR" },
                    { id: "bg", label: t("Pas Foto", "ID & BG") },
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    data-sensor-tab={tab.id}
                    aria-pressed={sensorTab === tab.id}
                    onClick={() => setSensorTab(tab.id)}
                    className={`relative h-8 rounded-lg text-[11.5px] font-bold transition-colors ${
                      sensorTab === tab.id ? "text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {sensorTab === tab.id && (
                      <motion.span
                        layoutId="sensorSubTabPill"
                        transition={{ type: "spring", stiffness: 500, damping: 36 }}
                        className="absolute inset-0 rounded-lg bg-[var(--surface)] shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {sensorTab === "redact" && (
                  <motion.div
                    key="tab-redact"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="flex flex-col gap-2.5"
                  >
                    {/* 1. Primary Deteksi + Target & Preset Chips */}
                    <button
                      type="button"
                      id="autoScanAllBtn"
                      disabled={autoScanMode !== null || redacting}
                      onClick={() => void handleAutoScanAll()}
                      className="btn-save-primary inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                    >
                      {autoScanMode === "all" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <Sparkle weight="duotone" className="h-4 w-4 shrink-0" />
                      )}
                      <span>
                        {autoScanMode === "all"
                          ? t("Memeriksa…", "Scanning…")
                          : t("Deteksi otomatis", "Auto-detect")}
                      </span>
                    </button>

                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label={t("Target sensor otomatis", "Auto-redaction targets")}
                    >
                      <button
                        type="button"
                        id="autoFaceBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void handleAutoFaces()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-[11.5px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        {autoScanMode === "face" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ScanFace className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                        )}
                        <span>{t("Wajah", "Faces")}</span>
                      </button>

                      <button
                        type="button"
                        id="autoOcrBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void handleAutoOcr()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-[11.5px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        {autoScanMode === "ocr" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ScanText className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                        )}
                        <span>{t("Teks / NIK", "PII / ID")}</span>
                      </button>

                      <button
                        type="button"
                        id="autoQrBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void handleAutoQr()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-[11.5px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        {autoScanMode === "qr" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <QrCode className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                        )}
                        <span>QR</span>
                      </button>

                      <button
                        type="button"
                        id="autoBodyBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void handleAutoBody()}
                        title={t("Auto-blur area dada/puting & genital secara lokal", "Auto-blur chest/nipples & intimate areas locally")}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-[11.5px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        {autoScanMode === "body" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                        )}
                        <span>{t("Area Intim", "Intimate / Chest")}</span>
                      </button>
                    </div>

                    {/* Clean Inline Document Presets (No Nested Accordion Clutter) */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted)]">
                        {t("Preset dokumen & bukti", "Document & receipt presets")}
                      </span>
                      <div
                        className="flex flex-wrap gap-1.5"
                        role="group"
                        aria-label={t("Preset dokumen cepat", "Quick document presets")}
                      >
                        {(
                          [
                            { id: "ktp", label: "e-KTP" },
                            { id: "transfer", label: t("Transfer", "Transfer") },
                            { id: "chat", label: "Chat WA" },
                            { id: "card", label: t("Kartu", "Card") },
                            { id: "resi", label: t("Resi", "Shipping") },
                          ] as Array<{ id: RedactTemplateId; label: string }>
                        ).map(tpl => (
                          <button
                            key={tpl.id}
                            type="button"
                            data-redact-template={tpl.id}
                            disabled={autoScanMode !== null || redacting}
                            onClick={() => void applyRedactTemplate(tpl.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                          >
                            {autoScanMode === tpl.id && <Loader2 className="h-3 w-3 animate-spin shrink-0" />}
                            <span>{tpl.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 2. Interactive Detected Areas Chip Strip (1-Click Select / Remove) */}
                    {redactBoxes.length > 0 && (
                      <div id="detectedBoxChips" className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2">
                        <div className="flex items-center justify-between text-[10.5px] font-bold text-[var(--muted)]">
                          <span>{t(`Area aktif (${redactBoxes.length})`, `Active areas (${redactBoxes.length})`)}</span>
                          {selectedBoxId && (
                            <button
                              type="button"
                              onClick={() => setSelectedBoxId(null)}
                              className="text-[10.5px] font-bold text-[var(--brand)] hover:underline"
                            >
                              {t("Atur semua", "Edit all")}
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {redactBoxes.map((b, idx) => {
                            const active = b.id === selectedBoxId;
                            return (
                              <span
                                key={b.id}
                                className={`inline-flex h-6 items-center gap-1 rounded-full border pl-2 pr-1 text-[10.5px] font-bold transition-colors ${
                                  active
                                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]"
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setSelectedBoxId(active ? null : b.id)}
                                  className="leading-none"
                                >
                                  {b.label || `Area ${idx + 1}`}
                                </button>
                                <button
                                  type="button"
                                  aria-label={t(`Hapus ${b.label || `Area ${idx + 1}`}`, `Remove ${b.label || `Area ${idx + 1}`}`)}
                                  onClick={() => {
                                    setRedactBoxes(prev => prev.filter(item => item.id !== b.id));
                                    if (selectedBoxId === b.id) setSelectedBoxId(null);
                                  }}
                                  className="grid h-4 w-4 place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--danger)] hover:text-white"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 3. Unified Apple-Style Settings Card: Blur Default, Intensity & Watermark Switch */}
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 flex flex-col gap-2.5">
                      <div
                        role="group"
                        aria-label={t("Gaya sensor", "Redaction style")}
                        className="grid grid-cols-4 gap-0.5 rounded-[10px] bg-[var(--subtle)] p-0.5"
                      >
                        {(
                          [
                            { id: "blur", label: "Blur" },
                            { id: "pixelate", label: "Pixel" },
                            { id: "solid", label: t("Hitam", "Solid") },
                            { id: "emoji", label: "Emoji" },
                          ] as Array<{ id: RedactStyle; label: string }>
                        ).map(st => (
                          <button
                            key={st.id}
                            type="button"
                            data-redact-style={st.id}
                            aria-pressed={redactStyle === st.id}
                            onClick={() => {
                              setRedactStyle(st.id);
                              if (selectedBoxId) {
                                setRedactBoxes(prev =>
                                  prev.map(b => (b.id === selectedBoxId ? { ...b, style: st.id, emoji: redactEmoji } : b)),
                                );
                              } else if (redactBoxes.length > 0) {
                                setRedactBoxes(prev => prev.map(b => ({ ...b, style: st.id, emoji: redactEmoji })));
                              }
                            }}
                            className={`h-8 rounded-lg text-[11.5px] font-bold ${
                              redactStyle === st.id
                                ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                                : "text-[var(--muted)]"
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      {(redactStyle === "blur" || redactStyle === "pixelate") && (
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[11px]">
                            <label htmlFor="redactStrengthRange" className="font-semibold text-[var(--muted)]">
                              {t("Intensitas", "Intensity")} {redactStyle === "blur" ? "blur" : "pixel"}
                            </label>
                            <span className="telemetry-mono font-extrabold text-[var(--brand)]">
                              {Math.round(redactStrength * 100)}%
                            </span>
                          </div>
                          <input
                            id="redactStrengthRange"
                            type="range"
                            min={25}
                            max={100}
                            value={Math.round(redactStrength * 100)}
                            onChange={e => {
                              const val = Number(e.target.value) / 100;
                              setRedactStrength(val);
                              if (selectedBoxId) {
                                setRedactBoxes(prev =>
                                  prev.map(b => (b.id === selectedBoxId ? { ...b, strength: val } : b)),
                                );
                              } else if (redactBoxes.length > 0) {
                                setRedactBoxes(prev => prev.map(b => ({ ...b, strength: val })));
                              }
                            }}
                            className="w-full accent-[var(--brand)]"
                          />
                          <p className="mt-1 text-[10px] leading-snug text-[var(--muted)]">
                            {t(
                              "Untuk NIK atau nomor rekening sangat sensitif, tersedia opsi Hitam permanen.",
                              "For highly sensitive ID or bank digits, irreversible Solid mode is also available.",
                            )}
                          </p>
                        </div>
                      )}

                      {redactStyle === "emoji" && (
                        <div className="flex items-center justify-between gap-1.5" role="group" aria-label={t("Pilih emoji sensor", "Pick redaction emoji")}>
                          <span className="text-[11px] font-semibold text-[var(--muted)]">{t("Pilih emoji:", "Emoji:")}</span>
                          <div className="flex items-center gap-1">
                            {REDACT_EMOJIS.map(em => (
                              <button
                                key={em}
                                type="button"
                                aria-pressed={redactEmoji === em}
                                onClick={() => {
                                  setRedactEmoji(em);
                                  if (selectedBoxId) {
                                    setRedactBoxes(prev =>
                                      prev.map(b => (b.id === selectedBoxId ? { ...b, emoji: em } : b)),
                                    );
                                  } else if (redactBoxes.length > 0) {
                                    setRedactBoxes(prev => prev.map(b => ({ ...b, emoji: em })));
                                  }
                                }}
                                className={`grid h-8 w-8 place-items-center rounded-lg border text-base ${
                                  redactEmoji === em
                                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                                    : "border-[var(--line)] bg-[var(--bg)]"
                                }`}
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Anti-Misuse Verification Watermark (Apple Switch Row) */}
                      <div className="border-t border-[var(--line)] pt-2 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="ktpWatermarkToggle" className="cursor-pointer text-[11.5px] font-bold text-[var(--ink)]">
                            {t("Watermark verifikasi", "Verification watermark")}
                          </label>
                          <button
                            id="ktpWatermarkToggle"
                            type="button"
                            role="switch"
                            aria-checked={wmEnabled}
                            onClick={() => setWmEnabled(prev => !prev)}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                              wmEnabled ? "bg-[var(--brand)]" : "bg-[var(--subtle)] border border-[var(--line)]"
                            }`}
                          >
                            <span
                              className={`inline-block h-4.5 w-4.5 rounded-full shadow-xs transition-transform ${
                                wmEnabled ? "translate-x-[22px] bg-[var(--brand-ink)]" : "translate-x-[3px] bg-[var(--ink)]"
                              }`}
                            />
                          </button>
                        </div>
                        {wmEnabled && (
                          <>
                            <div className="flex flex-wrap items-center gap-1">
                              {WATERMARK_PRESETS.map(pr => (
                                <button
                                  key={pr.id}
                                  type="button"
                                  onClick={() => setWmText(buildVerificationWatermarkText(pr.prefix))}
                                  className="h-6 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2 text-[10px] font-bold text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                                >
                                  {pr.label}
                                </button>
                              ))}
                            </div>
                            <input
                              id="ktpWatermarkInput"
                              type="text"
                              value={wmText}
                              onChange={e => setWmText(e.target.value)}
                              placeholder="HANYA UNTUK VERIFIKASI…"
                              aria-label="Teks watermark verifikasi KTP"
                              className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink)]"
                            />
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span className="font-semibold text-[var(--muted)]">{t("Tebal watermark:", "Opacity:")}</span>
                              <div className="inline-flex items-center gap-1" role="group" aria-label="Ketebalan watermark">
                                {[
                                  { v: 0.22, l: t("Tipis", "Light") },
                                  { v: 0.36, l: t("Sedang", "Medium") },
                                ].map(op => (
                                  <button
                                    key={op.l}
                                    type="button"
                                    aria-pressed={wmOpacity === op.v}
                                    onClick={() => setWmOpacity(op.v)}
                                    className={`h-6 rounded-md border px-2 font-bold ${
                                      wmOpacity === op.v
                                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                                        : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]"
                                    }`}
                                  >
                                    {op.l}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}

                {sensorTab === "scan" && (
                  <motion.div
                    key="tab-scan"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="flex flex-col gap-2.5"
                  >
                    <p className="text-[11px] leading-snug text-[var(--muted)]">
                      {t(
                        "Rapikan foto ijazah, KTP, atau kwitansi jadi hasil scan bersih tanpa watermark, atau salin teksnya secara lokal.",
                        "Turn phone photos of documents into crisp watermark-free scans, or copy text locally with OCR.",
                      )}
                    </p>
                    <button
                      type="button"
                      id="autoCropBtn"
                      disabled={autoScanMode !== null || redacting}
                      onClick={() => void onAutoCropStraighten(false)}
                      className="btn-action-tile inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[11px] px-3 text-xs font-bold"
                    >
                      {redacting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <PhCrop weight="duotone" className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                      )}
                      <span>{t("Auto-Crop & Luruskan Dokumen", "Auto-Crop & Straighten")}</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t("Mode scan kertas bersih", "Clean paper scan mode")}>
                      <button
                        type="button"
                        id="docScanColorBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void onEnhanceDocScan("color")}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                        <span className="truncate">{t("Scan Putih Bersih", "Clean Paper")}</span>
                      </button>
                      <button
                        type="button"
                        id="docScanBwBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void onEnhanceDocScan("bw")}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                        <span className="truncate">{t("Scan Hitam Putih", "Crisp B&W")}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        id="ocrCopyTextBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void handleCopyOcrText()}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        {autoScanMode === "ocr-copy" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {autoScanMode === "ocr-copy" ? t("Membaca…", "Reading…") : t("Ambil Teks (OCR)", "Extract Text")}
                        </span>
                      </button>
                      <button
                        type="button"
                        id="decodeQrBtn"
                        disabled={autoScanMode !== null || redacting}
                        onClick={() => void handleDecodeQr()}
                        title={t("Baca isi link QR code & cek phishing secara offline sebelum di-scan HP", "Read QR code link & check phishing offline before scanning")}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                      >
                        {autoScanMode === "qr" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        ) : (
                          <QrCode className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                        )}
                        <span className="truncate">{t("Cek Isi QR", "Inspect QR")}</span>
                      </button>
                    </div>

                    {qrPayloads.length > 0 && (
                      <div id="qrDecodedBox" className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2.5 flex flex-col gap-2">
                        <span className="text-[10.5px] font-bold text-[var(--muted)]">
                          {t("Isi QR Code (cek offline)", "QR Code Content (offline check)")}
                        </span>
                        {qrPayloads.map((qrText, idx) => {
                          const safety = inspectUrlSafety(qrText);
                          return (
                            <div key={idx} className="rounded-md border border-[var(--line)] bg-[var(--bg)] p-2 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    safety.urlsFound === 0
                                      ? "bg-[var(--subtle)] text-[var(--muted)]"
                                      : safety.level === "danger"
                                        ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                                        : safety.level === "warn"
                                          ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                                          : "bg-[var(--clean-soft)] text-[var(--clean)]"
                                  }`}
                                >
                                  {safety.urlsFound === 0
                                    ? t("Teks / QRIS", "Text / Data")
                                    : safety.level === "danger"
                                      ? t("Waspada Phishing / .APK", "Phishing / .APK Risk")
                                      : safety.level === "warn"
                                        ? t("Hati-hati", "Caution")
                                        : t("Link Aman (HTTPS)", "Safe Link (HTTPS)")}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(qrText);
                                      onToast(t("Isi QR disalin ✓", "QR content copied ✓"));
                                    } catch {
                                      onToast(t("Gagal menyalin.", "Failed to copy."));
                                    }
                                  }}
                                  className="h-6 rounded-md bg-[var(--ink)] px-2 text-[10px] font-bold text-[var(--bg)]"
                                >
                                  {t("Salin", "Copy")}
                                </button>
                              </div>
                              <p className="telemetry-mono break-all text-[10.5px] leading-snug text-[var(--ink)]">{qrText}</p>
                              {(isEn ? safety.reasonsEn : safety.reasonsId).length > 0 && (
                                <p className="text-[10.5px] font-semibold text-[var(--danger)]">
                                  {(isEn ? safety.reasonsEn : safety.reasonsId).join(" · ")}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {ocrCopiedText && (
                      <div id="ocrPreviewBox" className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10.5px] font-bold text-[var(--muted)]">{t("Hasil OCR lokal", "Local OCR output")}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const pii = redactSensitiveText(ocrCopiedText);
                                setOcrCopiedText(pii.redacted);
                                onToast(pii.totalMasked > 0 ? `${pii.totalMasked} PII disensor di teks ✓` : "Tidak ada PII di teks.");
                              }}
                              className="h-6 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-[10px] font-bold text-[var(--ink)] hover:border-[var(--brand)]"
                            >
                              {t("Sensor PII", "Mask PII")}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(ocrCopiedText);
                                  onToast(t("Teks OCR disalin ✓", "OCR text copied ✓"));
                                } catch {
                                  onToast(t("Gagal menyalin.", "Failed to copy."));
                                }
                              }}
                              className="h-6 rounded-md bg-[var(--ink)] px-2 text-[10px] font-bold text-[var(--bg)]"
                            >
                              {t("Salin", "Copy")}
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={3}
                          value={ocrCopiedText}
                          onChange={e => setOcrCopiedText(e.target.value)}
                          aria-label="Hasil teks OCR dari gambar"
                          className="w-full resize-y rounded-md border border-[var(--line)] bg-[var(--bg)] p-2 text-[11px] leading-relaxed text-[var(--ink)]"
                        />
                      </div>
                    )}
                  </motion.div>
                )}

                {sensorTab === "bg" && (
                  <motion.div
                    key="tab-bg"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="flex flex-col gap-2.5"
                  >
                    <p className="text-[11px] leading-snug text-[var(--muted)]">
                      {t(
                        "Ganti latar belakang untuk pas foto CPNS/SSCASN, hapus background PNG transparan, atau blur latar secara lokal.",
                        "Create red/blue ID portraits, transparent PNG cutouts, or privacy background blur 100% locally.",
                      )}
                    </p>
                    <div id="bgModeStrip" className="grid grid-cols-2 gap-1.5" role="group" aria-label="Mode latar belakang & pas foto">
                      {(
                        [
                          { id: "blur", label: t("Blur Latar", "Blur BG"), dot: "bg-neutral-400" },
                          { id: "transparent", label: t("Hapus BG (PNG)", "Cutout PNG"), dot: "bg-[repeating-conic-gradient(#ccc_0%_25%,#fff_0%_50%)] bg-[length:6px_6px]" },
                          { id: "red", label: t("Pas Foto Merah", "Red ID Photo"), dot: "bg-[#C8102E]" },
                          { id: "blue", label: t("Pas Foto Biru", "Blue ID Photo"), dot: "bg-[#0057B8]" },
                        ] as const
                      ).map(bg => (
                        <button
                          key={bg.id}
                          type="button"
                          data-bg-mode={bg.id}
                          disabled={redacting || autoScanMode !== null}
                          onClick={() => void onProcessBackground(bg.id)}
                          className="btn-action-tile inline-flex h-10 items-center justify-center gap-2 rounded-xl px-2.5 text-[11.5px] font-bold"
                        >
                          <span className={`h-3.5 w-3.5 shrink-0 rounded-full border border-black/15 ${bg.dot}`} />
                          <span className="truncate">{bg.label}</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {(sensorTab === "redact" || redactBoxes.length > 0 || wmEnabled) && (
                <div className="flex flex-col gap-2 pt-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-[var(--muted)]">
                      {redactBoxes.length > 0
                        ? t("Geser kotak atau tarik sudut untuk pas.", "Drag boxes or corners to adjust.")
                        : t("Atau seret langsung di foto.", "Or drag directly on the photo.")}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        id="redactUndoBtn"
                        disabled={redactBoxes.length === 0}
                        onClick={() => {
                          setRedactBoxes(prev => prev.slice(0, -1));
                          setSelectedBoxId(null);
                        }}
                        className="inline-flex items-center gap-1 font-bold text-[var(--ink)] transition-opacity hover:text-[var(--brand)] disabled:opacity-35"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        <span>Undo{redactBoxes.length > 0 ? ` (${redactBoxes.length})` : ""}</span>
                      </button>
                      <button
                        type="button"
                        id="redactResetBtn"
                        disabled={redactBoxes.length === 0 && !wmEnabled}
                        onClick={() => {
                          setRedactBoxes([]);
                          setSelectedBoxId(null);
                          setWmEnabled(false);
                        }}
                        className="inline-flex items-center gap-1 font-bold text-[var(--danger)] transition-opacity hover:opacity-80 disabled:opacity-35"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    id="applyRedactBtn"
                    disabled={(redactBoxes.length === 0 && (!wmEnabled || !wmText.trim())) || redacting || autoScanMode !== null}
                    onClick={() => void handleCommitRedactions()}
                    className="btn-brand-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[13px] px-4 text-[12.5px] font-extrabold"
                  >
                    <EyeSlash weight="duotone" className="h-[17px] w-[17px] shrink-0" />
                    {redacting
                      ? t("Memproses…", "Processing…")
                      : redactBoxes.length > 0 && wmEnabled
                        ? t(`Terapkan ${redactBoxes.length} area + Watermark`, `Apply ${redactBoxes.length} areas + Watermark`)
                        : wmEnabled
                          ? t("Terapkan Watermark Verifikasi", "Apply Verification Watermark")
                          : t(`Terapkan ${redactBoxes.length} area sensor`, `Apply ${redactBoxes.length} redacted areas`)}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTool === "meta" && selected.kind === "image" && (
            <MetadataHost
              blob={curVersion ? curVersion.blob : selected.file}
              filename={selected.file.name}
              lastModified={selected.file.lastModified}
              onApplied={onMetaApplied}
              onToast={onToast}
            />
          )}

          {activeTool === "watermark" && selected.kind === "image" && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                <BrandLogoMark logo={{ file: "gemini.png", mode: "pad" }} size="lg" />
                <div className="min-w-0">
                  <strong className="block text-[12.5px] font-extrabold text-[var(--ink)]">
                    {t("Hapus Bintang Google Gemini", "Remove Google Gemini Sparkle")}
                  </strong>
                  <span className="block text-[11px] text-[var(--muted)]">
                    {t("Pulihkan warna asli di pojok gambar secara otomatis", "Restore original corner pixels automatically")}
                  </span>
                </div>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
                {selected.watermarkNote ||
                  t(
                    "Sirna mendeteksi ikon bintang kecil di sudut foto buatan Google Gemini dan memulihkan piksel aslinya tanpa perlu coret manual.",
                    "Sirna detects the corner sparkle on Google Gemini images and mathematically restores the original background pixels with no manual painting.",
                  )}
              </p>
              <button
                type="button"
                disabled={watermarkRunning}
                onClick={onRunWatermark}
                className="btn-action-tile inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold"
              >
                <Wand2 className="h-3.5 w-3.5 text-[var(--brand)]" />
                {watermarkRunning
                  ? t("Memeriksa…", "Scanning…")
                  : t("Hapus bintang Gemini", "Remove Gemini sparkle")}
              </button>
            </div>
          )}

          {isTouch && (
            <button
              type="button"
              id="editorAddVideoBtn"
              onClick={onAddVideo}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--subtle)] text-xs font-bold text-[var(--ink)]"
            >
              <Film className="h-3.5 w-3.5" />
              {t("Tambah video dari galeri", "Add video from gallery")}
            </button>
          )}

          {/* Collapsible Technical X-Ray (C2PA X-Ray + 2-Layer 2026 Honesty Note) */}
          <details id="inspectorDisclosure" className="group border-b border-[var(--line)] pb-2.5">
            <summary className="flex h-9 cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold">
              <span>{t("Info teknis file", "Technical file details")}</span>
              <span className="text-[11px] font-medium text-[var(--muted)]">
                {t("Metadata & asal C2PA", "C2PA origin & metadata")}
              </span>
            </summary>
            {curInsp ? (
              <div className="mt-2 flex flex-col gap-2.5 text-[11.5px] text-[var(--muted)]">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-lg bg-[var(--subtle)] p-2">
                    <span className="block text-[10px]">Format</span>
                    <strong className="text-[var(--ink)] break-all">{curInsp.mime}</strong>
                  </div>
                  <div className="rounded-lg bg-[var(--subtle)] p-2">
                    <span className="block text-[10px]">Resolusi</span>
                    <strong className="text-[var(--ink)] tabular-nums">
                      {curInsp.dimensions ? `${curInsp.dimensions.width} × ${curInsp.dimensions.height}` : "-"}
                    </strong>
                  </div>
                </div>

                {/* C2PA X-Ray Claim Breakdown */}
                <div id="c2paXrayBox" className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <BrandLogoMark logo={{ svgId: "c2pa", mode: "pad" }} size="sm" />
                    <strong className="text-[var(--ink)]">Kartu Asal (C2PA)</strong>
                  </div>
                  <p>{curInsp.credentialEvidence}</p>
                  {c2paInfo && (
                    <div className="flex flex-col gap-1 border-t border-[var(--line)] pt-1.5">
                      {c2paInfo.claimGenerator && (
                        <p>
                          <span className="font-semibold text-[var(--ink)]">Dibuat oleh:</span>{" "}
                          {c2paInfo.claimGenerator}
                        </p>
                      )}
                      <p>
                        <span className="font-semibold text-[var(--ink)]">Asal konten:</span>{" "}
                        <span
                          className={
                            c2paInfo.sourceType === "ai"
                              ? "font-bold text-[var(--brand)]"
                              : c2paInfo.sourceType === "camera"
                                ? "font-bold text-[var(--clean)]"
                                : "font-semibold text-[var(--ink)]"
                          }
                        >
                          {c2paInfo.sourceLabel}
                        </span>
                      </p>
                      {c2paInfo.actions.length > 0 && (
                        <p>
                          <span className="font-semibold text-[var(--ink)]">Riwayat edit:</span>{" "}
                          {c2paInfo.actions.join(" → ")}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Honest 2-Layer 2026 Detection Note */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--subtle)] p-2.5 text-[11px] leading-relaxed">
                  <strong className="flex items-center gap-1 text-[var(--ink)]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                    2 Lapis Deteksi AI 2026
                  </strong>
                  <p className="mt-1">
                    <strong>Lapis 1 (Metadata &amp; C2PA/EXIF):</strong> dihapus lokal oleh Sirna.{" "}
                    <strong>Lapis 2 (Watermark piksel/audio seperti SynthID):</strong> tertanam di sinyal media sehingga tidak dijamin hilang 100%.
                  </p>
                </div>

                {integrity && (
                  <p>
                    <strong className="text-[var(--ink)]">Kondisi gambar:</strong>{" "}
                    {integrity.bytes === "pixel-data-preserved" ? "Kualitas asli utuh (tanpa re-kompres)" : "Disimpan ulang bersih"} ·{" "}
                    {integrity.remaining} jejak tersisa.
                  </p>
                )}

                {curInsp.traces.length > 0 && (
                  <div className="flex flex-col gap-1 max-h-36 overflow-auto">
                    {curInsp.traces.map((t, idx) => (
                      <div key={idx} className="rounded-lg bg-[var(--subtle)] px-2.5 py-1.5">
                        <strong className="block text-[var(--ink)]">{t.label}</strong>
                        <span className="break-all">{t.detail}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--muted)]">Memeriksa…</p>
            )}
          </details>

          {/* Bottom File Actions */}
          <div className="mt-auto flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              id="removeFileBtn"
              onClick={() => onRemoveItem(selected.id)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-3 text-xs font-bold text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("Hapus file", "Remove")}
            </button>
            <button
              type="button"
              id="restartBtn"
              onClick={onRestart}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--line)] px-3 text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("Reset semua", "Start over")}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
