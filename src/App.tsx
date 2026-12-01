import { useCallback, useEffect, useRef, useState } from "react";
import { HomeView } from "./components/HomeView";
import { Workbench } from "./components/Workbench";
import { scanMediaBlob } from "./engine/brands";
import { cleanImageBlob, cleanVideoBlob, type CleanProfile } from "./engine/cleaner";
import {
  buildOutputName,
  copyImageToClipboard,
  downloadBlob,
  exportZip,
  isMediaFile,
  isVideoFile,
} from "./engine/media";
import {
  addHistory,
  clearHistory,
  deleteHistory,
  getHistory,
  historySupported,
  listHistory,
  type HistoryEntry,
} from "./history";
import { inspectFile, type Inspection } from "./inspection";
import * as metaedit from "./metaedit";
import type { ExportOptions, MediaItem, ToolId, VersionLabel } from "./types";
import { optionSignature } from "./types";

let nextId = 1;

export function App() {
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false,
  );
  const [items, setItems] = useState<MediaItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [options, setOptions] = useState<ExportOptions>({
    profile: "label",
    format: "same",
    quality: 92,
    naming: "copy",
  });
  const [sampleLoading, setSampleLoading] = useState<number | null>(null);
  const [watermarkRunning, setWatermarkRunning] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyThumbs, setHistoryThumbs] = useState<Record<number, string>>({});
  const [toastMsg, setToastMsg] = useState<string>("");
  const toastTimer = useRef<number | null>(null);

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
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 2600);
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

  const refreshHistory = useCallback(async () => {
    if (!historySupported()) return;
    try {
      const list = await listHistory();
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

  const inspectSafe = useCallback(async (blob: Blob, name: string): Promise<Inspection | null> => {
    try {
      return await inspectFile(blob, name);
    } catch {
      return null;
    }
  }, []);

  const cleanOneItem = useCallback(
    async (item: MediaItem, opts: ExportOptions) => {
      const sig = optionSignature(opts);
      setItems(prev =>
        prev.map(x => (x.id === item.id ? { ...x, status: "cleaning", error: undefined } : x)),
      );
      try {
        const res =
          item.kind === "video"
            ? await cleanVideoBlob(item.file)
            : await cleanImageBlob(item.file, opts.profile, opts.format, opts.quality);
        const url = URL.createObjectURL(res.blob);
        const curInsp = await inspectSafe(res.blob, item.file.name);

        setItems(prev =>
          prev.map(x => {
            if (x.id !== item.id) return x;
            const others = x.versions.filter(v => v.label !== "Bersih");
            const nextVersions = [
              ...others,
              {
                label: "Bersih" as const,
                blob: res.blob,
                url,
                mime: res.mime,
                scan: res.scan,
                lossless: res.lossless,
                note: res.note,
              },
            ];
            return {
              ...x,
              status: "done",
              versions: nextVersions,
              currentVersion: "Bersih",
              currentInspection: curInsp,
              appliedSignature: sig,
            };
          }),
        );

        if (item.kind === "image" && !res.scan.hasAI && historySupported()) {
          void addHistory({
            name: item.file.name,
            tool: "clean",
            label: "0 label AI tersisa",
            blob: res.blob,
          }).then(() => refreshHistory());
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memproses file.";
        setItems(prev =>
          prev.map(x => (x.id === item.id ? { ...x, status: "error", error: msg } : x)),
        );
      }
    },
    [inspectSafe, refreshHistory],
  );

  const ingestFiles = useCallback(
    async (rawList: File[]) => {
      const valid = rawList.filter(isMediaFile);
      const skipped = rawList.length - valid.length;
      if (skipped > 0) showToast(`${skipped} file dilewati — format tidak didukung.`);
      if (!valid.length) return;

      const created: MediaItem[] = [];
      for (const file of valid) {
        const kind = isVideoFile(file) ? "video" : "image";
        const origUrl = URL.createObjectURL(file);
        const origScan = await scanMediaBlob(file, kind);
        const origInsp = await inspectSafe(file, file.name);
        created.push({
          id: nextId++,
          file,
          kind,
          origUrl,
          status: "cleaning",
          origScan,
          origInspection: origInsp,
          currentInspection: origInsp,
          versions: [
            {
              label: "Asli",
              blob: file,
              url: origUrl,
              mime: file.type || (kind === "video" ? "video/mp4" : "image/jpeg"),
              scan: origScan,
              lossless: true,
            },
          ],
          currentVersion: "Asli",
          appliedSignature: "",
        });
      }

      setItems(prev => [...prev, ...created]);
      setSelectedId(created[0].id);
      setActiveTool("clean");

      for (const item of created) {
        await cleanOneItem(item, options);
      }
      if (created.length === 1) {
        showToast("Beres ✓ 1 file bersih");
      } else {
        showToast(`Beres ✓ ${created.length} file diproses`);
      }
    },
    [cleanOneItem, inspectSafe, options, showToast],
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
        void ingestFiles(pasted);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [ingestFiles, showToast]);

  const selected = items.find(i => i.id === selectedId) ?? items[0] ?? null;

  const handleTrySample = useCallback(
    async (index: number) => {
      setSampleLoading(index);
      try {
        const mod = await import("./sample");
        const file = await mod.makeSampleFile(index);
        await ingestFiles([file]);
      } catch {
        showToast("Gagal memuat foto contoh.");
      } finally {
        setSampleLoading(null);
      }
    },
    [ingestFiles, showToast],
  );

  const handleChangeProfile = useCallback(
    async (profile: CleanProfile) => {
      const nextOpts: ExportOptions = { ...options, profile };
      setOptions(nextOpts);
      const imageItems = items.filter(i => i.kind === "image");
      for (const it of imageItems) {
        await cleanOneItem(it, nextOpts);
      }
    },
    [cleanOneItem, items, options],
  );

  const handleApplyChanges = useCallback(async () => {
    const imageItems = items.filter(i => i.kind === "image");
    for (const it of imageItems) {
      await cleanOneItem(it, options);
    }
    showToast("Perubahan diterapkan ✓");
  }, [cleanOneItem, items, options, showToast]);

  const handleDownload = useCallback(async () => {
    if (!selected) return;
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

    if (!ready.length) return;
    if (ready.length >= 2) {
      await exportZip(ready);
      showToast(`Mengunduh ${ready.length} file (ZIP) ✓`);
    } else {
      downloadBlob(ready[0].blob, ready[0].name);
      showToast("File diunduh ✓");
    }
  }, [items, options.naming, selected, showToast]);

  const handleCopyResult = useCallback(async () => {
    if (!selected || selected.currentVersion === "Asli") return;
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
      const insp = label === "Asli" ? selected.origInspection : await inspectSafe(v.blob, selected.file.name);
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
      const url = URL.createObjectURL(newBlob);
      const scan = await scanMediaBlob(newBlob, "image");
      const insp = await inspectSafe(newBlob, selected.file.name);
      setItems(prev =>
        prev.map(x => {
          if (x.id !== selected.id) return x;
          const others = x.versions.filter(v => v.label !== "Metadata");
          return {
            ...x,
            versions: [
              ...others,
              {
                label: "Metadata",
                blob: newBlob,
                url,
                mime: newBlob.type || x.file.type,
                scan,
                lossless: true,
                note: doneText,
              },
            ],
            currentVersion: "Metadata",
            currentInspection: insp,
          };
        }),
      );
      showToast(doneText || "Metadata diperbarui ✓");
    },
    [inspectSafe, selected, showToast],
  );

  const handleRunWatermark = useCallback(async () => {
    if (!selected || selected.kind !== "image") return;
    setWatermarkRunning(true);
    try {
      const curV = selected.versions.find(v => v.label === selected.currentVersion);
      const srcBlob = curV ? curV.blob : selected.file;
      const wm = await import("./watermark");
      const res = await wm.removeWatermark(srcBlob);
      if (res.kind !== "sparkle") {
        setItems(prev =>
          prev.map(x => (x.id === selected.id ? { ...x, watermarkNote: res.note } : x)),
        );
        showToast(res.note);
        return;
      }
      const outBlob = res.blob;
      const url = URL.createObjectURL(outBlob);
      const scan = await scanMediaBlob(outBlob, "image");
      const insp = await inspectSafe(outBlob, selected.file.name);
      setItems(prev =>
        prev.map(x => {
          if (x.id !== selected.id) return x;
          const others = x.versions.filter(v => v.label !== "Watermark");
          return {
            ...x,
            watermarkNote: res.note,
            versions: [
              ...others,
              {
                label: "Watermark",
                blob: outBlob,
                url,
                mime: outBlob.type || "image/png",
                scan,
                lossless: false,
              },
            ],
            currentVersion: "Watermark",
            currentInspection: insp,
          };
        }),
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
    setItems([]);
    setSelectedId(null);
    setActiveTool(null);
  }, []);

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

  return (
    <>
      {activeTool && selected ? (
        <Workbench
          items={items}
          selected={selected}
          activeTool={activeTool}
          options={options}
          dark={dark}
          isTouch={isTouch}
          watermarkRunning={watermarkRunning}
          onBack={() => setActiveTool(null)}
          onOpenHistory={() => {
            setActiveTool(null);
            requestAnimationFrame(() => {
              document.getElementById("historySection")?.scrollIntoView({ behavior: "smooth" });
            });
          }}
          onToggleTheme={toggleTheme}
          onAddFiles={() => fileInputRef.current?.click()}
          onAddVideo={() => videoInputRef.current?.click()}
          onSwitchTool={handleSwitchTool}
          onSelectItem={id => setSelectedId(id)}
          onSelectVersion={label => void handleSelectVersion(label)}
          onUpdateOptions={patch => setOptions(prev => ({ ...prev, ...patch }))}
          onChangeProfile={p => void handleChangeProfile(p)}
          onApplyChanges={() => void handleApplyChanges()}
          onDownload={() => void handleDownload()}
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
          onToggleTheme={toggleTheme}
          onPickFiles={() => fileInputRef.current?.click()}
          onPickVideo={() => videoInputRef.current?.click()}
          onPickFolder={() => folderInputRef.current?.click()}
          onDropFiles={files => void ingestFiles(files)}
          onTrySample={idx => void handleTrySample(idx)}
          sampleLoading={sampleLoading}
          queueCount={items.length}
          onResumeEditor={() => setActiveTool("clean")}
          history={history}
          historyThumbs={historyThumbs}
          onOpenHistory={async id => {
            const rec = await getHistory(id);
            if (!rec?.blob) return;
            const file = new File([rec.blob], rec.name, { type: rec.blob.type || "image/png" });
            await ingestFiles([file]);
          }}
          onDownloadHistory={async id => {
            const rec = await getHistory(id);
            if (!rec?.blob) return;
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
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/tiff,.heic,.heif,.tif,.tiff,video/mp4,video/quicktime,video/webm"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={e => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (list.length) void ingestFiles(list);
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
          if (list.length) void ingestFiles(list);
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
          if (list.length) void ingestFiles(list);
        }}
      />

      {/* Accessible Bottom Toast */}
      {toastMsg && (
        <div
          id="toast"
          role="status"
          aria-live="polite"
          className="motion-toast pointer-events-none fixed bottom-[calc(20px+env(safe-area-inset-bottom))] left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-full bg-[var(--ink)] px-4 py-2 text-center text-[13px] font-bold text-[var(--bg)] shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </>
  );
}
