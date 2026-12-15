import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import { Toaster, toast } from "sonner";
import { HomeView } from "./components/HomeView";
import { Workbench } from "./components/Workbench";
import { I18nProvider, useI18n } from "./i18n";
import { scanMediaBlob } from "./engine/brands";
import { celebratePrivacyWin } from "./engine/celebrate";
import { cleanImageBlob, cleanVideoBlob, type CleanProfile } from "./engine/cleaner";
import { isHeicBlob } from "./engine/heic";
import {
  buildOutputName,
  copyImageToClipboard,
  downloadBlob,
  exportZip,
  getMediaKind,
  isMediaFile,
  shareCleanFile,
} from "./engine/media";
import { getRuntimeOriginTrust } from "./engine/originGuard";
import { applyRedactionsToBlob, type RedactBox } from "./engine/redact";
import {
  readLocalStats,
  recordLocalClean,
  resetLocalStats,
  type LocalPrivacyStats,
} from "./engine/stats";
import { registerSirnaWebMcp } from "./engine/webmcp";
import {
  addHistory,
  clearHistory,
  deleteHistory,
  getHistory,
  historySupported,
  listHistory,
  type HistoryEntry,
} from "./history";
import {
  computeAiVerdict,
  inspectFile,
  shouldSkipImageCleaning,
  type Inspection,
} from "./inspection";
import * as metaedit from "./metaedit";
import type {
  DocPreviewMeta,
  ExportOptions,
  HomeMode,
  MediaItem,
  ToolId,
  VersionLabel,
} from "./types";
import { optionSignature } from "./types";

let nextId = 1;

function revokeItemUrls(item: MediaItem): void {
  const seen = new Set<string>();
  for (const v of item.versions) {
    if (v.url && !seen.has(v.url)) {
      seen.add(v.url);
      URL.revokeObjectURL(v.url);
    }
  }
  if (item.origUrl && !seen.has(item.origUrl)) {
    URL.revokeObjectURL(item.origUrl);
  }
}

function commitItemVersion(
  prev: MediaItem[],
  targetId: number,
  label: VersionLabel,
  nextVersion: MediaItem["versions"][number],
  extraPatch?: (item: MediaItem) => Partial<MediaItem>,
): MediaItem[] {
  if (!prev.some(x => x.id === targetId)) {
    if (nextVersion.url) URL.revokeObjectURL(nextVersion.url);
    return prev;
  }
  return prev.map(x => {
    if (x.id !== targetId) return x;
    const prevVer = x.versions.find(v => v.label === label);
    if (prevVer && prevVer.url !== x.origUrl && prevVer.url !== nextVersion.url) {
      URL.revokeObjectURL(prevVer.url);
    }
    const others = x.versions.filter(v => v.label !== label);
    return {
      ...x,
      versions: [...others, nextVersion],
      currentVersion: label,
      ...(extraPatch ? extraPatch(x) : {}),
    };
  });
}

function UnofficialMirrorAlert({ officialUrl, isFramed }: { officialUrl: string; isFramed: boolean }) {
  const { t } = useI18n();
  return (
    <div
      id="unofficialMirrorBanner"
      role="alert"
      className="sticky top-0 z-[70] border-b border-[var(--danger)]/45 bg-[var(--danger)] px-3 py-2 text-white shadow-md"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <span>
          {isFramed
            ? t(
                "PERINGATAN: Halaman ini disematkan di dalam iframe pihak ketiga (mirror tidak resmi). Jangan proses dokumen sensitif di sini.",
                "WARNING: Loaded inside a third-party iframe (unofficial mirror). Do not process sensitive documents here.",
              )
            : t(
                "PERINGATAN: Anda membuka salinan/mirror tidak resmi Sirna. Keamanan build ini tidak terverifikasi oleh sirna.limaraya.com.",
                "WARNING: You are viewing an unofficial Sirna mirror/clone. Build integrity is not verified by sirna.limaraya.com.",
              )}
        </span>
        <a
          href={officialUrl}
          target="_top"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#991B1B] shadow-xs hover:opacity-90"
        >
          {t("Buka Sirna Resmi ↗", "Open Official Sirna ↗")}
        </a>
      </div>
    </div>
  );
}

const ACCEPT_ALL =
  "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/tiff,image/svg+xml,.heic,.heif,.tif,.tiff,.svg,video/mp4,video/quicktime,video/webm,application/pdf,.pdf,audio/mpeg,audio/wav,audio/mp4,audio/flac,.mp3,.wav,.m4a,.flac,.docx,.xlsx,.pptx";
const ACCEPT_IMAGES =
  "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/tiff,image/svg+xml,.heic,.heif,.tif,.tiff,.svg";

export function App() {
  return <I18nProvider><AppContent /></I18nProvider>;
}

function AppContent() {
  const { t } = useI18n();
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false,
  );
  const originTrust = useMemo(() => getRuntimeOriginTrust(), []);
  const [homeMode, setHomeMode] = useState<HomeMode>("all");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const inWorkbenchRef = useRef(false);
  const [options, setOptions] = useState<ExportOptions>({
    profile: "privacy",
    format: "same",
    quality: 92,
    naming: "neutral",
    targetSizeKB: 0,
  });
  const [sampleLoading, setSampleLoading] = useState<number | null>(null);
  const [docSampleLoading, setDocSampleLoading] = useState<"pdf" | "docx" | "wav" | null>(null);
  const [redactSampleLoading, setRedactSampleLoading] = useState<"pii" | "qr" | null>(null);
  const [watermarkRunning, setWatermarkRunning] = useState(false);
  const [redacting, setRedacting] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyThumbs, setHistoryThumbs] = useState<Record<number, string>>({});
  const itemsRef = useRef<MediaItem[]>([]);
  itemsRef.current = items;
  const historyThumbsRef = useRef<Record<number, string>>({});
  historyThumbsRef.current = historyThumbs;
  const [saveHistory, setSaveHistory] = useState<boolean>(() => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem("sirna-save-history") === "1";
    } catch {
      return false;
    }
  });
  const saveHistoryRef = useRef(saveHistory);
  saveHistoryRef.current = saveHistory;
  const [instantVoid, setInstantVoid] = useState<boolean>(false);
  const instantVoidRef = useRef(instantVoid);
  instantVoidRef.current = instantVoid;
  const [autoBurnMinutes, setAutoBurnMinutes] = useState<0 | 5 | 15>(0);
  const [autoBurnLeftSec, setAutoBurnLeftSec] = useState<number | null>(null);
  const [burningVisual, setBurningVisual] = useState(false);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [burnNonce, setBurnNonce] = useState(0);
  const sessionEpoch = useRef(0);
  const clearingSession = useRef(false);
  const pendingHistory = useRef(new Set<Promise<void>>());
  const [localStats, setLocalStats] = useState<LocalPrivacyStats>(() => readLocalStats());

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const isTouch =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(pointer: coarse)").matches;
  const canPickFolder =
    typeof HTMLInputElement !== "undefined" && "webkitdirectory" in document.createElement("input");

  const showToast = useCallback((msg: string) => {
    const isSuccess = msg.includes("✓");
    const clean = msg.replace(/\s*✓\s*/g, " ").replace(/\s+/g, " ").trim();
    if (/^(gagal|failed|could not)/i.test(clean)) toast.error(clean);
    else if (isSuccess) toast.success(clean);
    else toast(clean);
  }, []);

  const toggleTheme = useCallback(() => {
    setDark(prev => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("sirna-theme", next ? "dark" : "light");
      } catch {
        /* ignore private mode */
      }
      return next;
    });
  }, []);

  const toggleSaveHistory = useCallback(
    (next: boolean) => {
      setSaveHistory(next);
      try {
        if (next) localStorage.setItem("sirna-save-history", "1");
        else localStorage.removeItem("sirna-save-history");
      } catch {
        /* ignore private mode */
      }
      showToast(
        next
          ? "Riwayat lokal diaktifkan (disimpan hanya di browser ini) ✓"
          : "Riwayat hasil baru dinonaktifkan ✓",
      );
    },
    [showToast],
  );

  const refreshHistory = useCallback(async () => {
    if (!historySupported() || clearingSession.current) return;
    const epoch = sessionEpoch.current;
    try {
      const list = await listHistory();
      if (epoch !== sessionEpoch.current || clearingSession.current) return;
      setHistory(list);
      const thumbs: Record<number, string> = {};
      for (const item of list) {
        if (item.thumb) thumbs[item.id] = URL.createObjectURL(item.thumb);
      }
      setHistoryThumbs(prev => {
        Object.values(prev).forEach(u => URL.revokeObjectURL(u));
        return thumbs;
      });
    } catch {
      /* ignore IndexedDB errors */
    }
  }, []);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    const unregisterWebMcp = registerSirnaWebMcp();
    return () => {
      unregisterWebMcp();
      itemsRef.current.forEach(revokeItemUrls);
      Object.values(historyThumbsRef.current).forEach(u => URL.revokeObjectURL(u));
    };
  }, []);

  const inspectSafe = useCallback(async (blob: Blob, name: string): Promise<Inspection | null> => {
    try {
      return await inspectFile(blob, name);
    } catch {
      return null;
    }
  }, []);

  const cleanOneItem = useCallback(
    async (item: MediaItem, opts: ExportOptions) => {
      const epoch = sessionEpoch.current;
      if (clearingSession.current) return { outcome: "error" as const };
      const sig = optionSignature(opts);
      const statusNote =
        item.kind === "image" && isHeicBlob(item.file, item.file.name)
          ? "Mengonversi HEIC secara lokal…"
          : item.kind === "image" && (/\.svg$/i.test(item.file.name) || item.file.type === "image/svg+xml")
            ? "Membersihkan kode & metadata SVG…"
            : item.kind === "video"
              ? "Membersihkan metadata & timestamp video…"
              : item.kind === "pdf"
                ? "Membersihkan metadata & script PDF…"
                : item.kind === "audio"
                  ? "Membersihkan tag audio…"
                  : item.kind === "office"
                    ? "Membersihkan properti & media Office…"
                    : undefined;

      setItems(prev =>
        prev.map(x =>
          x.id === item.id ? { ...x, status: "cleaning", statusNote, error: undefined } : x,
        ),
      );

      try {
        let resBlob: Blob;
        let resMime: string;
        let resLossless = true;
        let resNote: string | undefined;
        let resScan = item.origScan;
        let docMeta: DocPreviewMeta | undefined;
        let nothingRemoved = false;

        if (item.kind === "video") {
          const res = await cleanVideoBlob(item.file);
          resBlob = res.blob;
          resMime = res.mime;
          resLossless = res.lossless;
          resNote = res.note;
          resScan = res.scan;
          nothingRemoved =
            res.blob.size === item.file.size &&
            !res.note?.startsWith("Dihapus") &&
            item.aiVerdict === "clean";
        } else if (item.kind === "pdf") {
          const { cleanPdfBlob } = await import("./engine/pdf");
          const res = await cleanPdfBlob(item.file, { stripAnnotations: opts.profile === "deep" });
          resBlob = res.blob;
          resMime = res.mime;
          resLossless = res.lossless;
          resNote = res.note;
          resScan = await scanMediaBlob(res.blob, "pdf");
          docMeta = {
            pageCount: res.summary.pageCount,
            removedFields: res.removedFields,
            annotationCount: res.summary.annotationCount,
            hasEmbeddedFiles: res.summary.hasEmbeddedFiles,
          };
          nothingRemoved = res.removedFields.length === 0;
        } else if (item.kind === "audio") {
          const { cleanAudioBlob } = await import("./engine/audio");
          const res = await cleanAudioBlob(item.file);
          resBlob = res.blob;
          resMime = res.mime;
          resLossless = res.lossless;
          resNote = res.note;
          resScan = await scanMediaBlob(res.blob, "audio");
          docMeta = { removedFields: res.removedTags };
          nothingRemoved = res.removedTags.length === 0;
        } else if (item.kind === "office") {
          const { cleanOfficeBlob } = await import("./engine/office");
          const res = await cleanOfficeBlob(item.file, item.file.name);
          resBlob = res.blob;
          resMime = res.mime;
          resLossless = res.lossless;
          resNote = res.note;
          resScan = await scanMediaBlob(res.blob, "office");
          docMeta = { removedFields: res.removedFields };
          nothingRemoved = res.removedFields.length === 0;
        } else {
          const res = await cleanImageBlob(
            item.file,
            opts.profile,
            opts.format,
            opts.quality,
            opts.targetSizeKB,
            item.file.name,
          );
          resBlob = res.blob;
          resMime = res.mime;
          resLossless = res.lossless;
          resNote = res.note;
          resScan = res.scan;
        }

        if (epoch !== sessionEpoch.current || clearingSession.current) return { outcome: "error" as const };
        if (nothingRemoved) {
          setItems(prev =>
            prev.map(x =>
              x.id === item.id
                ? {
                    ...x,
                    status: "done",
                    statusNote: undefined,
                    alreadyClean: true,
                    aiVerdict: x.aiVerdict === "ai-detected" ? x.aiVerdict : "clean",
                    currentVersion: "Asli",
                    appliedSignature: sig,
                    docMeta: docMeta ?? x.docMeta,
                  }
                : x,
            ),
          );
          return {
            outcome: "skipped-clean" as const,
            blob: item.file,
            mime: item.versions[0]?.mime || item.file.type || "application/octet-stream",
          };
        }

        const curInsp = await inspectSafe(resBlob, item.file.name);
        if (epoch !== sessionEpoch.current || clearingSession.current) return { outcome: "error" as const };
        const url = URL.createObjectURL(resBlob);
        const finalScan = resScan ?? { found: [], types: [], interesting: [], hasAI: false };

        setItems(prev =>
          commitItemVersion(
            prev,
            item.id,
            "Bersih",
            {
              label: "Bersih",
              blob: resBlob,
              url,
              mime: resMime,
              scan: finalScan,
              lossless: resLossless,
              note: resNote,
            },
            x => ({
              status: "done",
              statusNote: undefined,
              alreadyClean: false,
              currentInspection: curInsp,
              appliedSignature: sig,
              docMeta: docMeta ?? x.docMeta,
            }),
          ),
        );

        if (saveHistoryRef.current) {
          const beforeT = item.origInspection
            ? item.origInspection.traces.filter(t => t.kind !== "filename").length
            : 0;
          const afterT = curInsp ? curInsp.traces.filter(t => t.kind !== "filename").length : 0;
          const removedT = Math.max(docMeta?.removedFields?.length ?? 0, Math.max(0, beforeT - afterT));
          const savedB = Math.max(0, item.file.size - resBlob.size);
          setLocalStats(recordLocalClean(removedT, savedB));
          if (item.kind === "image" && !finalScan.hasAI && historySupported()) {
            const write = addHistory({ name: item.file.name, tool: "clean", label: "Hasil diproses", blob: resBlob })
              .then(() => refreshHistory()).catch(() => { /* optional history write failed */ });
            pendingHistory.current.add(write);
            void write.finally(() => pendingHistory.current.delete(write));
          }
        }
        try {
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate(12);
          }
        } catch {
          /* ignore */
        }
        return { outcome: "cleaned" as const, blob: resBlob, mime: resMime };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memproses file.";
        setItems(prev =>
          prev.map(x =>
            x.id === item.id ? { ...x, status: "error", statusNote: undefined, error: msg } : x,
          ),
        );
        return { outcome: "error" as const };
      }
    },
    [inspectSafe, refreshHistory],
  );

  const ingestFiles = useCallback(
    async (rawList: File[], ingestOpts?: { allowInstant?: boolean }) => {
      if (clearingSession.current) return;
      const epoch = sessionEpoch.current;
      const valid = rawList.filter(isMediaFile);
      const skipped = rawList.length - valid.length;
      if (skipped > 0) showToast(`${skipped} file dilewati (format tidak didukung).`);
      if (!valid.length) return;

      const sig = optionSignature(options);
      const created: MediaItem[] = [];
      const toProcess: MediaItem[] = [];
      const instantMap = new Map<number, { name: string; blob: Blob }>();

      for (let idx = 0; idx < valid.length; idx++) {
        const file = valid[idx];
        const kind = getMediaKind(file);
        const origUrl = URL.createObjectURL(file);
        const origScan = await scanMediaBlob(file, kind);
        const origInsp = await inspectSafe(file, file.name);
        if (epoch !== sessionEpoch.current || clearingSession.current) {
          URL.revokeObjectURL(origUrl);
          created.forEach(revokeItemUrls);
          return;
        }
        const aiVerdict = computeAiVerdict(origScan, origInsp);
        const skipNow =
          kind === "image" && !!origInsp && !origInsp.limited &&
          shouldSkipImageCleaning(aiVerdict, isHeicBlob(file, file.name), options);

        const defaultMime =
          file.type ||
          (kind === "video"
            ? "video/mp4"
            : kind === "pdf"
              ? "application/pdf"
              : kind === "audio"
                ? "audio/mpeg"
                : "image/jpeg");

        const item: MediaItem = {
          id: nextId++,
          file,
          kind,
          origUrl,
          status: skipNow ? "done" : "cleaning",
          alreadyClean: skipNow,
          aiVerdict,
          origScan,
          origInspection: origInsp,
          currentInspection: origInsp,
          versions: [
            {
              label: "Asli",
              blob: file,
              url: origUrl,
              mime: defaultMime,
              scan: origScan,
              lossless: true,
            },
          ],
          currentVersion: "Asli",
          appliedSignature: skipNow ? sig : "",
        };
        created.push(item);
        if (skipNow) {
          instantMap.set(item.id, {
            name: buildOutputName(file.name, kind, defaultMime, "neutral", idx),
            blob: file,
          });
        } else {
          toProcess.push(item);
        }
      }

      setItems(prev => [...prev, ...created]);
      setSelectedId(created[0].id);
      setActiveTool(homeMode === "redact" && created[0].kind === "image" ? "redact" : "clean");

      let cleanedCount = 0;
      let alreadyCleanCount = created.length - toProcess.length;
      for (let i = 0; i < toProcess.length; i++) {
        const item = toProcess[i];
        if (epoch !== sessionEpoch.current || clearingSession.current) return;
        const res = await cleanOneItem(item, options);
        if (epoch !== sessionEpoch.current || clearingSession.current) return;
        if (res.outcome === "cleaned") {
          cleanedCount++;
          instantMap.set(item.id, {
            name: buildOutputName(item.file.name, item.kind, res.mime, "neutral", i),
            blob: res.blob,
          });
        } else if (res.outcome === "skipped-clean") {
          alreadyCleanCount++;
          instantMap.set(item.id, {
            name: buildOutputName(item.file.name, item.kind, res.mime, "neutral", i),
            blob: res.blob,
          });
        }
      }

      if (ingestOpts?.allowInstant && instantVoidRef.current) {
        const instantBatch = created
          .map(c => instantMap.get(c.id))
          .filter((x): x is { name: string; blob: Blob } => Boolean(x));
        if (instantBatch.length >= 2) {
          await exportZip(instantBatch);
          showToast(t(`${instantBatch.length} file hasil diunduh (ZIP) ✓`, `${instantBatch.length} results downloaded (ZIP) ✓`));
          void celebratePrivacyWin();
          return;
        }
        if (instantBatch.length === 1) {
          downloadBlob(instantBatch[0].blob, instantBatch[0].name);
          showToast(t("File hasil diunduh otomatis ✓", "Result downloaded automatically ✓"));
          void celebratePrivacyWin();
          return;
        }
      }

      const failedCount = created.length - cleanedCount - alreadyCleanCount;
      if (failedCount > 0) {
        showToast(t(`Gagal memproses ${failedCount} file. Periksa hasil masing-masing.`, `Failed to process ${failedCount} ${failedCount === 1 ? "file" : "files"}. Review each result.`));
      } else if (cleanedCount === 0 && alreadyCleanCount > 0) {
        showToast(
          alreadyCleanCount === 1
            ? t("Tidak ada penanda terdeteksi ✓", "No markers detected ✓")
            : t(`${alreadyCleanCount} file tidak perlu diproses ✓`, `${alreadyCleanCount} files did not need processing ✓`),
        );
      } else if (created.length === 1) {
        showToast(t("File selesai diproses ✓", "File processed ✓"));
        if (cleanedCount > 0) void celebratePrivacyWin();
      } else {
        showToast(t(`${cleanedCount} file diproses ✓`, `${cleanedCount} files processed ✓`));
        if (cleanedCount > 0) void celebratePrivacyWin();
      }
    },
    [cleanOneItem, homeMode, inspectSafe, options, showToast, t],
  );

  /* Global Paste (⌘V / Ctrl+V) */
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const active = document.activeElement;
      if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) return;
      const cd = e.clipboardData;
      if (!cd) return;
      const pasted: File[] = [];
      if (cd.files?.length) {
        pasted.push(...Array.from(cd.files));
      } else if (cd.items?.length) {
        for (const it of Array.from(cd.items)) {
          if (it.kind === "file") {
            const f = it.getAsFile();
            if (f) pasted.push(f);
          }
        }
      }
      if (pasted.length) {
        e.preventDefault();
        showToast("File ditempel dari clipboard ✓");
        void ingestFiles(pasted, { allowInstant: true });
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [ingestFiles, showToast]);

  const selected = items.find(i => i.id === selectedId) ?? items[0] ?? null;

  /* Keep activeTool valid when switching to non-image file */
  useEffect(() => {
    if (selected && selected.kind !== "image" && activeTool && activeTool !== "clean") {
      setActiveTool("clean");
    }
  }, [activeTool, selected]);

  const handleTrySample = useCallback(
    async (index: number) => {
      if (clearingSession.current) return;
      const epoch = sessionEpoch.current;
      setSampleLoading(index);
      try {
        const mod = await import("./sample");
        const file = await mod.makeSampleFile(index);
        if (epoch === sessionEpoch.current && !clearingSession.current) await ingestFiles([file]);
      } catch {
        showToast("Gagal memuat foto contoh.");
      } finally {
        setSampleLoading(null);
      }
    },
    [ingestFiles, showToast],
  );

  const handleTryDocSample = useCallback(
    async (kind: "pdf" | "docx" | "wav") => {
      if (clearingSession.current) return;
      const epoch = sessionEpoch.current;
      setDocSampleLoading(kind);
      try {
        const mod = await import("./sample");
        const file = await mod.makeSampleDocumentFile(kind);
        if (epoch === sessionEpoch.current && !clearingSession.current) await ingestFiles([file]);
      } catch {
        showToast("Gagal membuat file contoh.");
      } finally {
        setDocSampleLoading(null);
      }
    },
    [ingestFiles, showToast],
  );

  const handleTryRedactSample = useCallback(
    async (kind: "pii" | "qr") => {
      if (clearingSession.current) return;
      const epoch = sessionEpoch.current;
      setRedactSampleLoading(kind);
      try {
        const mod = await import("./sample");
        const file = await mod.makeSampleRedactFile(kind);
        if (epoch === sessionEpoch.current && !clearingSession.current) await ingestFiles([file]);
      } catch {
        showToast("Gagal membuat contoh sensor.");
      } finally {
        setRedactSampleLoading(null);
      }
    },
    [ingestFiles, showToast],
  );

  const handleChangeProfile = useCallback(
    async (profile: CleanProfile) => {
      const epoch = sessionEpoch.current;
      if (clearingSession.current) return;
      const nextOpts: ExportOptions = { ...options, profile };
      setOptions(nextOpts);
      const targetItems = items.filter(i => i.kind === "image" || i.kind === "pdf");
      for (const it of targetItems) {
        if (epoch !== sessionEpoch.current || clearingSession.current) return;
        await cleanOneItem(it, nextOpts);
      }
    },
    [cleanOneItem, items, options],
  );

  const handleApplyChanges = useCallback(async () => {
    const epoch = sessionEpoch.current;
    if (clearingSession.current) return;
    const imageItems = items.filter(i => i.kind === "image");
    let failures = 0;
    for (const it of imageItems) {
      if (epoch !== sessionEpoch.current || clearingSession.current) return;
      const result = await cleanOneItem(it, options);
      if (result.outcome === "error") failures++;
    }
    if (epoch !== sessionEpoch.current || clearingSession.current) return;
    showToast(failures ? t("Gagal menerapkan sebagian perubahan. Tinjau hasil.", "Failed to apply some changes. Review results.") : t("Perubahan diterapkan ✓", "Changes applied ✓"));
  }, [cleanOneItem, items, options, showToast, t]);

  const handleApplyRedactions = useCallback(
    async (boxes: RedactBox[], watermarkText = "", watermarkOpacity = 0.36) => {
      if (!selected || selected.kind !== "image" || (!boxes.length && !watermarkText.trim())) return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const targetMime =
          options.format === "same"
            ? curV?.mime === "image/png" || curV?.mime === "image/webp"
              ? curV.mime
              : "image/jpeg"
            : options.format;
        const { blob: outBlob, mime } = await applyRedactionsToBlob(
          srcBlob,
          boxes,
          targetMime,
          options.quality,
          watermarkText,
          watermarkOpacity,
        );
        const url = URL.createObjectURL(outBlob);
        const scan = await scanMediaBlob(outBlob, "image");
        const insp = await inspectSafe(outBlob, selected.file.name);

        const noteParts: string[] = [];
        if (boxes.length) noteParts.push(`${boxes.length} area disensor`);
        if (watermarkText.trim()) noteParts.push("watermark verifikasi");

        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: outBlob,
              url,
              mime,
              scan,
              lossless: false,
              note: `${noteParts.join(" + ")} permanen (0 metadata).`,
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        showToast(`${noteParts.join(" + ")} diterapkan ✓`);
        void celebratePrivacyWin();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal menerapkan sensor.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, options.format, options.quality, selected, showToast],
  );

  const handleProcessBackground = useCallback(
    async (mode: "blur" | "transparent" | "red" | "blue" = "blur") => {
      if (!selected || selected.kind !== "image") return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const targetMime =
          mode === "transparent"
            ? "image/png"
            : options.format === "same"
              ? curV?.mime === "image/png" || curV?.mime === "image/webp"
                ? curV.mime
                : "image/jpeg"
              : options.format;
        const { processBackgroundAuto } = await import("./engine/autodetect");
        const { blob: outBlob, mime } = await processBackgroundAuto(srcBlob, mode, targetMime, options.quality);
        const url = URL.createObjectURL(outBlob);
        const scan = await scanMediaBlob(outBlob, "image");
        const insp = await inspectSafe(outBlob, selected.file.name);
        const labelMap = {
          blur: "Latar belakang diblur otomatis lokal (0 metadata).",
          transparent: "Latar belakang dihapus menjadi PNG transparan lokal (0 metadata).",
          red: "Latar belakang diganti merah pas foto lokal (0 metadata).",
          blue: "Latar belakang diganti biru pas foto lokal (0 metadata).",
        } as const;
        const toastMap = {
          blur: "Latar belakang diblur otomatis ✓",
          transparent: "Background dihapus (PNG transparan) ✓",
          red: "Pas foto latar merah siap ✓",
          blue: "Pas foto latar biru siap ✓",
        } as const;

        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: outBlob,
              url,
              mime,
              scan,
              lossless: false,
              note: labelMap[mode],
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        showToast(toastMap[mode]);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal memproses latar belakang.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, options.format, options.quality, selected, showToast],
  );

  const handleAutoCropStraighten = useCallback(
    async (silent = false) => {
      if (!selected || selected.kind !== "image") {
        return { blob: null as Blob | null, changed: false, cropped: false, straightened: false, angleDeg: 0 };
      }
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const targetMime =
          options.format === "same"
            ? curV?.mime === "image/png" || curV?.mime === "image/webp"
              ? curV.mime
              : "image/jpeg"
            : options.format;
        const { autoCropAndStraightenDocument } = await import("./engine/docscan");
        const res = await autoCropAndStraightenDocument(srcBlob, targetMime, options.quality);
        if (!res.changed) {
          if (!silent) showToast("Dokumen sudah rapi & lurus ✓");
          return { blob: srcBlob, changed: false, cropped: false, straightened: false, angleDeg: 0 };
        }

        const url = URL.createObjectURL(res.blob);
        const scan = await scanMediaBlob(res.blob, "image");
        const insp = await inspectSafe(res.blob, selected.file.name);
        const parts: string[] = [];
        if (res.cropped) parts.push("auto-crop");
        if (res.straightened) parts.push(`diluruskan ${Math.abs(res.angleDeg)}°`);

        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: res.blob,
              url,
              mime: res.mime,
              scan,
              lossless: false,
              note: `Dokumen dirapikan (${parts.join(" & ")}) lokal.`,
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        if (!silent) showToast(`Dokumen dirapikan (${parts.join(" & ")}) ✓`);
        return {
          blob: res.blob,
          changed: true,
          cropped: res.cropped,
          straightened: res.straightened,
          angleDeg: res.angleDeg,
        };
      } catch (err) {
        if (!silent) showToast(err instanceof Error ? err.message : "Gagal merapikan dokumen.");
        return { blob: null as Blob | null, changed: false, cropped: false, straightened: false, angleDeg: 0 };
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, options.format, options.quality, selected, showToast],
  );

  const handleEnhanceDocScan = useCallback(
    async (look: "color" | "bw" = "color") => {
      if (!selected || selected.kind !== "image") return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const targetMime =
          options.format === "same"
            ? curV?.mime === "image/png" || curV?.mime === "image/webp"
              ? curV.mime
              : "image/jpeg"
            : options.format;
        const { enhanceDocumentScanBlob } = await import("./engine/docscan");
        const res = await enhanceDocumentScanBlob(srcBlob, look, targetMime, options.quality);
        const url = URL.createObjectURL(res.blob);
        const scan = await scanMediaBlob(res.blob, "image");
        const insp = await inspectSafe(res.blob, selected.file.name);
        const labelNote = look === "bw" ? "Scan Hitam Putih tajam" : "Scan Putih Bersih (warna terjaga)";

        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: res.blob,
              url,
              mime: res.mime,
              scan,
              lossless: false,
              note: `${labelNote} lokal (0 watermark, 0 metadata).`,
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        showToast(`${labelNote} selesai ✓ (0 watermark)`);
        void celebratePrivacyWin();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal memproses mode scan dokumen.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, options.format, options.quality, selected, showToast],
  );

  const handleStripPdfAnnotations = useCallback(async () => {
    if (!selected || selected.kind !== "pdf") return;
    const targetId = selected.id;
    setRedacting(true);
    try {
      const { cleanPdfBlob } = await import("./engine/pdf");
      const res = await cleanPdfBlob(selected.file, { stripAnnotations: true });
      const url = URL.createObjectURL(res.blob);
      const scan = await scanMediaBlob(res.blob, "pdf");
      const insp = await inspectSafe(res.blob, selected.file.name);
      setItems(prev =>
        commitItemVersion(
          prev,
          targetId,
          "Bersih",
          {
            label: "Bersih",
            blob: res.blob,
            url,
            mime: res.mime,
            scan,
            lossless: true,
            note: res.note,
          },
          () => ({
            alreadyClean: false,
            docMeta: {
              pageCount: res.summary.pageCount,
              removedFields: res.removedFields,
              annotationCount: res.summary.annotationCount,
              hasEmbeddedFiles: res.summary.hasEmbeddedFiles,
            },
            currentInspection: insp,
          }),
        ),
      );
      showToast("Anotasi & komentar PDF dihapus ✓");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus anotasi PDF.");
    } finally {
      setRedacting(false);
    }
  }, [inspectSafe, selected, showToast]);

  const handleWatermarkPdf = useCallback(
    async (text: string, opacity = 0.28) => {
      if (!selected || selected.kind !== "pdf") return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const { addWatermarkToPdfBlob } = await import("./engine/pdf");
        const res = await addWatermarkToPdfBlob(srcBlob, text, opacity);
        const url = URL.createObjectURL(res.blob);
        const scan = await scanMediaBlob(res.blob, "pdf");
        const insp = await inspectSafe(res.blob, selected.file.name);
        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: res.blob,
              url,
              mime: res.mime,
              scan,
              lossless: false,
              note: res.note,
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        showToast(`Watermark ditambahkan ke ${res.pageCount} halaman PDF ✓`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal menambah watermark PDF.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, selected, showToast],
  );

  const handleExportImageAsPdf = useCallback(async () => {
    if (!selected || selected.kind !== "image") return;
    setRedacting(true);
    try {
      const curV = selected.versions.find(v => v.label === selected.currentVersion);
      const srcBlob = curV ? curV.blob : selected.file;
      const { imageBlobToCleanPdf } = await import("./engine/pdf");
      const { blob } = await imageBlobToCleanPdf(srcBlob);
      const outName = buildOutputName(selected.file.name, "pdf", "application/pdf", options.naming, 0);
      downloadBlob(blob, outName);
      showToast("Diekspor ke PDF bersih (0 metadata) ✓");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengekspor gambar ke PDF.");
    } finally {
      setRedacting(false);
    }
  }, [options.naming, selected, showToast]);

  const handleMergeQueueToPdf = useCallback(async () => {
    const mergeable = items
      .filter(it => it.kind === "pdf" || it.kind === "image")
      .map(it => {
        const curV = it.versions.find(v => v.label === it.currentVersion);
        return {
          blob: curV ? curV.blob : it.file,
          kind: it.kind as "pdf" | "image",
        };
      });
    if (mergeable.length < 2) {
      showToast("Tambahkan minimal 2 file PDF atau gambar untuk digabung.");
      return;
    }
    setRedacting(true);
    try {
      const { mergeFilesToCleanPdf } = await import("./engine/pdf");
      const res = await mergeFilesToCleanPdf(mergeable);
      const mergedName =
        options.naming === "neutral"
          ? buildOutputName("merged.pdf", "pdf", "application/pdf", "neutral", 0)
          : `gabungan-${res.pageCount}hal.pdf`;
      downloadBlob(res.blob, mergedName);
      void celebratePrivacyWin();
      showToast(`${mergeable.length} file digabung jadi 1 PDF bersih (${res.pageCount} halaman) ✓`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menggabungkan PDF.");
    } finally {
      setRedacting(false);
    }
  }, [items, options.naming, showToast]);

  const handleExtractPdfPages = useCallback(
    async (pageSpec: string) => {
      if (!selected || selected.kind !== "pdf") return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const { extractPdfPages } = await import("./engine/pdf");
        const res = await extractPdfPages(srcBlob, pageSpec);
        const url = URL.createObjectURL(res.blob);
        const scan = await scanMediaBlob(res.blob, "pdf");
        const insp = await inspectSafe(res.blob, selected.file.name);
        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: res.blob,
              url,
              mime: res.mime,
              scan,
              lossless: true,
              note: res.note,
            },
            x => ({
              alreadyClean: false,
              docMeta: x.docMeta ? { ...x.docMeta, pageCount: res.pageCount } : undefined,
              currentInspection: insp,
            }),
          ),
        );
        showToast(`${res.pageCount} halaman PDF diekstrak ✓`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal memisahkan halaman PDF.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, selected, showToast],
  );

  const handleRotatePdf = useCallback(
    async (angleDeg: 90 | 180 | 270 = 90) => {
      if (!selected || selected.kind !== "pdf") return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const { rotatePdfPages } = await import("./engine/pdf");
        const res = await rotatePdfPages(srcBlob, angleDeg);
        const url = URL.createObjectURL(res.blob);
        const scan = await scanMediaBlob(res.blob, "pdf");
        const insp = await inspectSafe(res.blob, selected.file.name);
        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: res.blob,
              url,
              mime: res.mime,
              scan,
              lossless: true,
              note: res.note,
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        showToast(`PDF diputar ${angleDeg}° ✓`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal memutar halaman PDF.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, selected, showToast],
  );

  const handleSignPdf = useCallback(
    async (sigPngBlob: Blob, pageTarget: "last" | "first", corner: "bottom-right" | "bottom-center" | "bottom-left") => {
      if (!selected || selected.kind !== "pdf") return;
      const targetId = selected.id;
      setRedacting(true);
      try {
        const curV = selected.versions.find(v => v.label === selected.currentVersion);
        const srcBlob = curV ? curV.blob : selected.file;
        const { signPdfBlob } = await import("./engine/pdf");
        const res = await signPdfBlob(srcBlob, sigPngBlob, { pageTarget, corner });
        const url = URL.createObjectURL(res.blob);
        const scan = await scanMediaBlob(res.blob, "pdf");
        const insp = await inspectSafe(res.blob, selected.file.name);
        setItems(prev =>
          commitItemVersion(
            prev,
            targetId,
            "Sensor",
            {
              label: "Sensor",
              blob: res.blob,
              url,
              mime: res.mime,
              scan,
              lossless: false,
              note: res.note,
            },
            () => ({ alreadyClean: false, currentInspection: insp }),
          ),
        );
        showToast(`Tanda tangan ditempel di halaman ${res.signedPage} ✓`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal menandatangani PDF.");
      } finally {
        setRedacting(false);
      }
    },
    [inspectSafe, selected, showToast],
  );

  const handleAnonymizeVoice = useCallback(async (semitones = -3.2) => {
    if (!selected || selected.kind !== "audio") return;
    const targetId = selected.id;
    setRedacting(true);
    try {
      const curV = selected.versions.find(v => v.label === selected.currentVersion);
      const srcBlob = curV ? curV.blob : selected.file;
      const { anonymizeVoiceWav } = await import("./engine/audio");
      const outBlob = await anonymizeVoiceWav(srcBlob, semitones);
      const url = URL.createObjectURL(outBlob);
      const scan = await scanMediaBlob(outBlob, "audio");
      const insp = await inspectSafe(outBlob, selected.file.name);
      setItems(prev =>
        commitItemVersion(
          prev,
          targetId,
          "Sensor",
          {
            label: "Sensor",
            blob: outBlob,
            url,
            mime: "audio/wav",
            scan,
            lossless: false,
            note: "Suara disamarkan lokal via Web Audio (WAV bersih tanpa metadata).",
          },
          () => ({ alreadyClean: false, currentInspection: insp }),
        ),
      );
      showToast("Suara disamarkan secara lokal ✓");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menyamarkan suara.");
    } finally {
      setRedacting(false);
    }
  }, [inspectSafe, selected, showToast]);

  const handleDownload = useCallback(async (): Promise<boolean> => {
    if (!selected) return false;
    const ready = items
      .map((it, idx) => {
        if (it.currentVersion === "Asli") return null;
        const v = it.versions.find(ver => ver.label === it.currentVersion);
        if (!v) return null;
        return {
          name: buildOutputName(it.file.name, it.kind, v.mime, options.naming, idx),
          blob: v.blob,
        };
      })
      .filter((x): x is { name: string; blob: Blob } => x !== null);

    if (!ready.length) return false;
    if (ready.length >= 2) {
      await exportZip(ready);
      showToast(`Mengunduh ${ready.length} file (ZIP) ✓`);
    } else {
      downloadBlob(ready[0].blob, ready[0].name);
      showToast("File diunduh ✓");
    }
    return true;
  }, [items, options.naming, selected, showToast]);

  const handleShareFile = useCallback(async () => {
    if (!selected || selected.currentVersion === "Asli") return;
    const v = selected.versions.find(ver => ver.label === selected.currentVersion);
    if (!v) return;
    const idx = Math.max(0, items.findIndex(i => i.id === selected.id));
    const filename = buildOutputName(selected.file.name, selected.kind, v.mime, options.naming, idx);
    const status = await shareCleanFile(v.blob, filename);
    if (status === "shared") showToast("File bersih dibagikan ✓");
    else if (status === "unsupported") {
      downloadBlob(v.blob, filename);
      showToast("Share langsung tidak didukung, file diunduh ✓");
    }
  }, [items, options.naming, selected, showToast]);

  const handleCopyResult = useCallback(async () => {
    if (!selected || selected.currentVersion === "Asli" || selected.kind !== "image") return;
    const v = selected.versions.find(ver => ver.label === selected.currentVersion);
    if (!v) return;
    try {
      const ok = await copyImageToClipboard(v.blob);
      showToast(ok ? "Gambar bersih disalin ✓" : "Clipboard gambar tidak didukung browser ini.");
    } catch {
      showToast("Gagal menyalin gambar.");
    }
  }, [selected, showToast]);

  const handleCopyPrompt = useCallback(
    async (prompt: string) => {
      try {
        await navigator.clipboard.writeText(prompt);
        showToast("Prompt AI disalin ✓");
      } catch {
        showToast("Gagal menyalin prompt.");
      }
    },
    [showToast],
  );

  const handleSelectVersion = useCallback(
    async (label: VersionLabel) => {
      if (!selected) return;
      const v = selected.versions.find(ver => ver.label === label);
      if (!v) return;
      const insp =
        label === "Asli" ? selected.origInspection : await inspectSafe(v.blob, selected.file.name);
      setItems(prev =>
        prev.map(x =>
          x.id === selected.id ? { ...x, currentVersion: label, currentInspection: insp } : x,
        ),
      );
    },
    [inspectSafe, selected],
  );

  const handleMetaApplied = useCallback(
    async (newBlob: Blob, doneText: string) => {
      if (!selected) return;
      const targetId = selected.id;
      const url = URL.createObjectURL(newBlob);
      const scan = await scanMediaBlob(newBlob, "image");
      const insp = await inspectSafe(newBlob, selected.file.name);
      setItems(prev =>
        commitItemVersion(
          prev,
          targetId,
          "Metadata",
          {
            label: "Metadata",
            blob: newBlob,
            url,
            mime: newBlob.type || selected.file.type,
            scan,
            lossless: true,
            note: doneText,
          },
          () => ({ currentInspection: insp }),
        ),
      );
      showToast(doneText || "Metadata diperbarui ✓");
    },
    [inspectSafe, selected, showToast],
  );

  const handleRunWatermark = useCallback(async () => {
    if (!selected || selected.kind !== "image") return;
    const targetId = selected.id;
    setWatermarkRunning(true);
    try {
      const curV = selected.versions.find(v => v.label === selected.currentVersion);
      const srcBlob = curV ? curV.blob : selected.file;
      const wm = await import("./watermark");
      const res = await wm.removeWatermark(srcBlob);
      if (res.kind !== "sparkle") {
        setItems(prev =>
          prev.map(x => (x.id === targetId ? { ...x, watermarkNote: res.note } : x)),
        );
        showToast(res.note);
        return;
      }
      const outBlob = res.blob;
      const url = URL.createObjectURL(outBlob);
      const scan = await scanMediaBlob(outBlob, "image");
      const insp = await inspectSafe(outBlob, selected.file.name);
      setItems(prev =>
        commitItemVersion(
          prev,
          targetId,
          "Watermark",
          {
            label: "Watermark",
            blob: outBlob,
            url,
            mime: outBlob.type || "image/png",
            scan,
            lossless: false,
          },
          () => ({ watermarkNote: res.note, currentInspection: insp }),
        ),
      );
      showToast("Sparkle Gemini dihapus ✓");
    } catch {
      showToast("Gagal memproses hapus watermark.");
    } finally {
      setWatermarkRunning(false);
    }
  }, [inspectSafe, selected, showToast]);

  const handleSwitchTool = useCallback(
    (tool: ToolId) => {
      if (activeTool === "meta" && metaedit.isMetaDirty()) {
        showToast("Terapkan atau batalkan perubahan metadata dulu.");
        return;
      }
      setActiveTool(tool);
      if (tool === "watermark") {
        void handleRunWatermark();
      }
    },
    [activeTool, handleRunWatermark, showToast],
  );

  const handleRemoveItem = useCallback(
    (id: number) => {
      setItems(prev => {
        const target = prev.find(x => x.id === id);
        if (target) revokeItemUrls(target);
        const next = prev.filter(x => x.id !== id);
        if (!next.length) {
          setActiveTool(null);
          setSelectedId(null);
        } else if (selectedId === id) {
          setSelectedId(next[0].id);
        }
        return next;
      });
    },
    [selectedId],
  );

  const handleRestart = useCallback(() => {
    setItems(prev => {
      prev.forEach(revokeItemUrls);
      return [];
    });
    setSelectedId(null);
    setActiveTool(null);
  }, []);

  const handleBurnSession = useCallback(async () => {
    if (clearingSession.current) return;
    clearingSession.current = true;
    sessionEpoch.current += 1;
    setBurningVisual(true);
    setBurnNonce(n => n + 1);
    setItems(prev => {
      prev.forEach(revokeItemUrls);
      return [];
    });
    setSelectedId(null);
    setActiveTool(null);
    setHistoryThumbs(prev => {
      Object.values(prev).forEach(u => URL.revokeObjectURL(u));
      return {};
    });
    setHistory([]);
    let historyFailed = false;
    try {
      await Promise.allSettled([...pendingHistory.current]);
      if (historySupported()) await clearHistory();
    } catch {
      historyFailed = true;
    } finally {
      setLocalStats(resetLocalStats());
      clearingSession.current = false;
      setBurningVisual(false);
    }
    if (historyFailed) {
      showToast(t("Gagal menghapus riwayat lokal. Hapus data situs melalui browser.", "Failed to clear local history. Clear site data in your browser."));
    } else {
      showToast(t("Sesi aplikasi dikosongkan ✓", "Application session cleared ✓"));
    }
  }, [showToast, t]);

  const burnSessionRef = useRef(handleBurnSession);
  burnSessionRef.current = handleBurnSession;

  const toggleInstantVoid = useCallback(
    (next: boolean) => {
      setInstantVoid(next);
      showToast(
        next
          ? "Auto-Sirna aktif ✓ File drop/tempel langsung dibersihkan & diunduh nama acak"
          : "Auto-Sirna dimatikan (tinjau di editor terlebih dahulu) ✓",
      );
    },
    [showToast],
  );

  const cycleAutoBurn = useCallback(() => {
    setAutoBurnMinutes(prev => {
      const next: 0 | 5 | 15 = prev === 0 ? 5 : prev === 5 ? 15 : 0;
      showToast(
        next === 0
          ? "Timer Auto-Burn dimatikan ✓"
          : `Auto-Burn aktif: sesi hangus otomatis setelah ${next} menit idle ✓`,
      );
      return next;
    });
  }, [showToast]);

  const handleDownloadAndBurn = useCallback(async () => {
    const downloaded = await handleDownload();
    if (!downloaded) return;
    await new Promise(resolve => setTimeout(resolve, 450));
    await handleBurnSession();
  }, [handleBurnSession, handleDownload]);

  /* Service Worker update listener */
  useEffect(() => {
    const onUpdate = () => {
      setSwUpdateReady(true);
    };
    window.addEventListener("sirna:sw-update", onUpdate);
    return () => window.removeEventListener("sirna:sw-update", onUpdate);
  }, []);

  /* Double-Esc Panic Burn shortcut outside text inputs */
  useEffect(() => {
    let lastEsc = 0;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const now = Date.now();
      if (now - lastEsc <= 650) {
        lastEsc = 0;
        void burnSessionRef.current();
      } else {
        lastEsc = now;
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  /* Auto-Burn idle countdown */
  const hasSessionData = items.length > 0 || history.length > 0;
  useEffect(() => {
    if (autoBurnMinutes === 0 || !hasSessionData) {
      setAutoBurnLeftSec(null);
      return;
    }
    let remaining = autoBurnMinutes * 60;
    setAutoBurnLeftSec(remaining);
    const resetIdle = () => {
      remaining = autoBurnMinutes * 60;
      setAutoBurnLeftSec(remaining);
    };
    window.addEventListener("pointerdown", resetIdle, { passive: true });
    window.addEventListener("keydown", resetIdle);
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(timer);
        setAutoBurnLeftSec(null);
        void burnSessionRef.current();
      } else {
        setAutoBurnLeftSec(remaining);
      }
    }, 1000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", resetIdle);
      window.removeEventListener("keydown", resetIdle);
    };
  }, [autoBurnMinutes, hasSessionData]);

  /* Keyboard shortcuts in Workbench */
  useEffect(() => {
    if (!activeTool || !selected) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleDownload();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c") {
        const sel = window.getSelection()?.toString();
        if (!sel) {
          e.preventDefault();
          void handleCopyResult();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTool, handleCopyResult, handleDownload, selected]);

  useEffect(() => {
    const inWorkbench = Boolean(activeTool && selected);
    if (inWorkbench === inWorkbenchRef.current) return;
    inWorkbenchRef.current = inWorkbench;
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      document.getElementById(inWorkbench ? "editorBackBtn" : "heroTitle")?.focus({ preventScroll: true });
    });
  }, [activeTool, selected]);

  const pickerAccept = homeMode === "redact" ? ACCEPT_IMAGES : ACCEPT_ALL;

  return (
    <MotionConfig reducedMotion="user">
      {originTrust.status === "unofficial-mirror" && (
        <UnofficialMirrorAlert officialUrl={originTrust.officialUrl} isFramed={originTrust.isFramed} />
      )}
      {burningVisual && (
        <div
          role="status"
          aria-live="polite"
          className="void-burn-curtain pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-[#050506]/92 backdrop-blur-md"
        >
          <div className="rounded-2xl border border-[#34D399]/35 bg-[#0E0E11] px-6 py-4 text-center shadow-2xl">
            <p className="telemetry-mono text-xs font-extrabold tracking-[0.14em] text-[#34D399]">
              {t("MENGHAPUS SESI", "CLEARING SESSION")}
            </p>
          </div>
        </div>
      )}
      {activeTool && selected ? (
        <Workbench
          items={items}
          selected={selected}
          activeTool={activeTool}
          options={options}
          dark={dark}
          isTouch={isTouch}
          watermarkRunning={watermarkRunning}
          redacting={redacting}
          originTrust={originTrust}
          onBack={() => setActiveTool(null)}
          onOpenHistory={() => {
            setActiveTool(null);
            requestAnimationFrame(() => {
              const panel = document.getElementById("historySection");
              if (panel instanceof HTMLDetailsElement) panel.open = true;
              panel?.scrollIntoView({ block: "start" });
            });
          }}
          onBurnSession={() => void handleBurnSession()}
          onDownloadAndBurn={() => void handleDownloadAndBurn()}
          autoBurnMinutes={autoBurnMinutes}
          autoBurnLeftSec={autoBurnLeftSec}
          onCycleAutoBurn={cycleAutoBurn}
          onToggleTheme={toggleTheme}
          saveHistory={saveHistory}
          onToggleSaveHistory={toggleSaveHistory}
          onHelp={() => { setActiveTool(null); requestAnimationFrame(() => { const panel = document.getElementById("faqSection"); if (panel instanceof HTMLDetailsElement) panel.open = true; panel?.scrollIntoView({ block: "start" }); }); }}
          onAddFiles={() => fileInputRef.current?.click()}
          onAddVideo={() => videoInputRef.current?.click()}
          onSwitchTool={handleSwitchTool}
          onSelectItem={id => setSelectedId(id)}
          onSelectVersion={label => void handleSelectVersion(label)}
          onUpdateOptions={patch => setOptions(prev => ({ ...prev, ...patch }))}
          onChangeProfile={p => void handleChangeProfile(p)}
          onApplyChanges={() => void handleApplyChanges()}
          onApplyRedactions={(boxes, wm, op) => handleApplyRedactions(boxes, wm, op)}
          onAutoCropStraighten={silent => handleAutoCropStraighten(silent)}
          onEnhanceDocScan={look => handleEnhanceDocScan(look)}
          onProcessBackground={mode => handleProcessBackground(mode)}
          onStripPdfAnnotations={() => handleStripPdfAnnotations()}
          onWatermarkPdf={(txt, op) => handleWatermarkPdf(txt, op)}
          onExtractPdfPages={spec => handleExtractPdfPages(spec)}
          onRotatePdf={ang => handleRotatePdf(ang)}
          onSignPdf={(png, pt, cr) => handleSignPdf(png, pt, cr)}
          onExportImageAsPdf={() => handleExportImageAsPdf()}
          onMergeQueueToPdf={() => handleMergeQueueToPdf()}
          onAnonymizeVoice={st => handleAnonymizeVoice(st)}
          onDownload={() => void handleDownload()}
          onShareFile={() => void handleShareFile()}
          onCopyResult={() => void handleCopyResult()}
          onCopyPrompt={p => void handleCopyPrompt(p)}
          onMetaApplied={(b, d) => handleMetaApplied(b, d)}
          onRunWatermark={() => void handleRunWatermark()}
          onRemoveItem={handleRemoveItem}
          onRestart={handleRestart}
          onToast={showToast}
        />
      ) : (
        <HomeView
          dark={dark}
          originTrust={originTrust}
          homeMode={homeMode}
          onChangeHomeMode={setHomeMode}
          onToggleTheme={toggleTheme}
          onPickFiles={() => fileInputRef.current?.click()}
          onPickVideo={() => videoInputRef.current?.click()}
          onPickFolder={() => folderInputRef.current?.click()}
          onDropFiles={files => void ingestFiles(files, { allowInstant: true })}
          onTrySample={idx => void handleTrySample(idx)}
          sampleLoading={sampleLoading}
          onTryDocSample={kind => void handleTryDocSample(kind)}
          docSampleLoading={docSampleLoading}
          onTryRedactSample={kind => void handleTryRedactSample(kind)}
          redactSampleLoading={redactSampleLoading}
          localStats={localStats}
          onResetStats={() => {
            setLocalStats(resetLocalStats());
            showToast("Statistik lokal direset ✓");
          }}
          queueCount={items.length}
          onResumeEditor={() => setActiveTool("clean")}
          saveHistory={saveHistory}
          onToggleSaveHistory={toggleSaveHistory}
          profile={options.profile}
          onChangeProfile={p => setOptions(prev => ({ ...prev, profile: p }))}
          instantVoid={instantVoid}
          onToggleInstantVoid={toggleInstantVoid}
          autoBurnMinutes={autoBurnMinutes}
          autoBurnLeftSec={autoBurnLeftSec}
          onCycleAutoBurn={cycleAutoBurn}
          swUpdateReady={swUpdateReady}
          onReloadApp={() => window.location.reload()}
          onBurnSession={() => void handleBurnSession()}
          burnNonce={burnNonce}
          history={history}
          historyThumbs={historyThumbs}
          onOpenHistory={async id => {
            const epoch = sessionEpoch.current;
            const rec = await getHistory(id);
            if (!rec?.blob || epoch !== sessionEpoch.current || clearingSession.current) return;
            const file = new File([rec.blob], rec.name, { type: rec.blob.type || "image/png" });
            await ingestFiles([file]);
          }}
          onDownloadHistory={async id => {
            const epoch = sessionEpoch.current;
            const rec = await getHistory(id);
            if (!rec?.blob || epoch !== sessionEpoch.current || clearingSession.current) return;
            downloadBlob(rec.blob, rec.name);
            showToast("File diunduh ✓");
          }}
          onDeleteHistory={async id => {
            await deleteHistory(id);
            void refreshHistory();
          }}
          onClearHistory={async () => {
            await clearHistory();
            void refreshHistory();
            showToast("History dihapus ✓");
          }}
          onToast={showToast}
          isTouch={isTouch}
          canPickFolder={canPickFolder}
        />
      )}

      {/* Hidden Native File Inputs */}
      <input
        ref={fileInputRef}
        id="fileInput"
        type="file"
        multiple
        accept={pickerAccept}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={e => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (list.length) void ingestFiles(list, { allowInstant: true });
        }}
      />
      <input
        ref={videoInputRef}
        id="videoInput"
        type="file"
        multiple
        accept="video/*"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={e => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (list.length) void ingestFiles(list, { allowInstant: true });
        }}
      />
      <input
        ref={folderInputRef}
        id="folderInput"
        type="file"
        multiple
        webkitdirectory=""
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={e => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (list.length) void ingestFiles(list, { allowInstant: true });
        }}
      />

      {/* Keep notifications above the workbench action dock, including mobile safe areas. */}
      <Toaster
        position="bottom-right"
        offset={activeTool && selected ? { bottom: "calc(160px + env(safe-area-inset-bottom, 0px))" } : 24}
        mobileOffset={activeTool && selected ? { bottom: "calc(160px + env(safe-area-inset-bottom, 0px))" } : 16}
        theme={dark ? "dark" : "light"}
        richColors
        visibleToasts={1}
        duration={2800}
        toastOptions={{
          style: {
            borderRadius: "16px",
            fontFamily: "inherit",
            fontSize: "13px",
            fontWeight: 700,
          },
        }}
      />
    </MotionConfig>
  );
}
