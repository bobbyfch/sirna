import { useState, type DragEvent } from "react";
import {
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Moon,
  Plus,
  Sun,
  Trash2,
  UploadCloud,
} from "lucide-react";
import type { HistoryEntry } from "../history";

interface HomeViewProps {
  dark: boolean;
  onToggleTheme: () => void;
  onPickFiles: () => void;
  onPickVideo: () => void;
  onPickFolder: () => void;
  onDropFiles: (files: File[]) => void;
  onTrySample: (index: number) => void;
  sampleLoading: number | null;
  queueCount: number;
  onResumeEditor: () => void;
  history: HistoryEntry[];
  historyThumbs: Record<number, string>;
  onOpenHistory: (id: number) => void;
  onDownloadHistory: (id: number) => void;
  onDeleteHistory: (id: number) => void;
  onClearHistory: () => void;
  isTouch: boolean;
  canPickFolder: boolean;
}

const SAMPLES = [
  { idx: 0, name: "Potret", img: "/assets/samples/portrait-studio.webp", logo: "/assets/logos/openai.png", pad: true, alt: "Potret studio" },
  { idx: 1, name: "Produk", img: "/assets/samples/matcha-cafe.webp", logo: "/assets/logos/midjourney.png", pad: false, alt: "Produk kafe" },
  { idx: 2, name: "Malam", img: "/assets/samples/tokyo-rain.webp", logo: "/assets/logos/gemini.png", pad: true, alt: "Jalan malam" },
  { idx: 3, name: "Vila", img: "/assets/samples/bali-villa.webp", logo: "/assets/logos/firefly.png", pad: false, alt: "Vila tropis" },
];

const FAQS = [
  {
    q: "Kenapa sosmed bisa tahu fotoku dari AI?",
    a: "Karena di dalam file ada catatan metadata & wadah C2PA. Sirna membersihkan penanda tertanam secara lokal; platform tetap bisa mendeteksi lewat metode lain.",
  },
  {
    q: "Apakah file asliku aman dan pernah diunggah?",
    a: "Aman. Hasilnya adalah file baru, file asli tidak diubah, dan 0 KB data pernah keluar dari browser perangkatmu.",
  },
  {
    q: "Format apa saja yang didukung?",
    a: "JPG, PNG, WebP, HEIC/TIFF (jika didukung browser), serta video MP4 & MOV (pembersihan metadata tanpa re-encode).",
  },
  {
    q: "History tersimpan di mana?",
    a: "Hanya di perangkat ini (IndexedDB browser, maks 20 foto). Tidak diunggah ke mana pun dan bisa dihapus kapan saja.",
  },
];

export function HomeView({
  dark,
  onToggleTheme,
  onPickFiles,
  onPickVideo,
  onPickFolder,
  onDropFiles,
  onTrySample,
  sampleLoading,
  queueCount,
  onResumeEditor,
  history,
  historyThumbs,
  onOpenHistory,
  onDownloadHistory,
  onDeleteHistory,
  onClearHistory,
  isTouch,
  canPickFolder,
}: HomeViewProps) {
  const [dragging, setDragging] = useState(false);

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

  return (
    <div className="motion-view min-h-dvh flex flex-col">
      {/* Calm Hairline Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] glass-chrome pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/logo.svg"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 rounded-[8px] shrink-0 shadow-[0_6px_14px_-6px_rgba(232,69,44,0.55)]"
            />
            <span className="text-[16px] font-extrabold tracking-[-0.04em]">Sirna</span>
            <span className="hidden sm:inline text-xs font-medium text-[var(--muted)]">100% lokal</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              id="themeBtn"
              onClick={onToggleTheme}
              aria-label={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
              aria-pressed={dark}
              className="grid h-9 w-9 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--brand)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              id="topAddBtn"
              onClick={onPickFiles}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 text-[13px] font-bold text-[var(--bg)] transition-opacity hover:opacity-88"
            >
              <Plus className="h-4 w-4" />
              <span>File</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pb-12">
        {/* Centered One-Click Hero & Drop Stage */}
        <section id="heroSection" className="pt-8 sm:pt-12 pb-6 text-center">
          <h1 className="mx-auto max-w-3xl text-[clamp(36px,6vw,64px)] font-extrabold leading-[1.05] tracking-[-0.045em]">
            Lebih sedikit jejak.<br />
            <span className="text-[var(--brand)]">Lebih banyak kendali.</span>
          </h1>
          <p className="mx-auto mt-3.5 max-w-lg text-[15.5px] sm:text-[17px] leading-relaxed text-[var(--muted)]">
            Periksa label AI dan metadata pada foto atau video, langsung di perangkatmu.
          </p>

          {queueCount > 0 && (
            <div className="mt-4 inline-flex items-center gap-2.5 rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)] py-1.5 pl-4 pr-2 text-xs font-semibold">
              <span>{queueCount} file di antrean</span>
              <button
                type="button"
                id="resumeBtn"
                onClick={onResumeEditor}
                className="rounded-full bg-[var(--brand)] px-3 py-1 text-xs font-bold text-white"
              >
                Buka editor
              </button>
            </div>
          )}

          {/* Single Dropzone */}
          <div className="mx-auto mt-7 max-w-[640px] rounded-[24px] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[0_20px_50px_-36px_rgba(20,20,19,0.18)]">
            <div
              id="dropZone"
              role="button"
              tabIndex={0}
              aria-label="Upload foto atau video"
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
              className={`flex flex-col items-center justify-center rounded-[16px] border-[1.5px] border-dashed px-5 py-9 sm:py-11 transition-colors select-none cursor-pointer ${
                dragging
                  ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                  : "border-[var(--ink)]/20 bg-[var(--bg)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
              }`}
            >
              <div className="grid h-12 w-12 place-items-center rounded-[14px] bg-gradient-to-br from-[#F45E43] via-[#E8452C] to-[#C8311B] text-white shadow-[0_12px_26px_-12px_rgba(232,69,44,0.55)]">
                <UploadCloud className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-[20px] font-bold tracking-[-0.03em]">Taruh berkas di sini</h2>
              <p className="mt-1 text-[13.5px] text-[var(--muted)]">
                Seret file, tempel{" "}
                <kbd className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--ink)]">
                  ⌘V
                </kbd>
                , atau pilih dari perangkat
              </p>

              <div
                className="mt-5 flex flex-wrap items-center justify-center gap-2"
                onClick={e => e.stopPropagation()}
              >
                <button
                  type="button"
                  id="pickLabel"
                  onClick={onPickFiles}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--ink)] px-5 text-[13.5px] font-bold text-[var(--bg)] transition-opacity hover:opacity-88"
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>Pilih File</span>
                </button>
                {isTouch && (
                  <button
                    type="button"
                    id="videoPickBtn"
                    onClick={onPickVideo}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 text-[13px] font-bold text-[var(--ink)]"
                  >
                    <Film className="h-4 w-4" />
                    <span>Video</span>
                  </button>
                )}
                {canPickFolder && !isTouch && (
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

              <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] opacity-75">
                JPG · PNG · WebP · HEIC · MP4 · MOV
              </p>
            </div>
          </div>

          {/* Compact 4-Thumb Sample Row with Real Generator Logos */}
          <div id="sampleRow" className="mx-auto mt-5 max-w-[640px]">
            <p className="mb-2.5 text-xs font-semibold text-[var(--muted)]">Coba foto contoh</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="group" aria-label="Foto contoh berlabel AI">
              {SAMPLES.map(s => (
                <button
                  key={s.idx}
                  type="button"
                  id={s.idx === 0 ? "sampleBtn" : undefined}
                  disabled={sampleLoading !== null}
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
                    {sampleLoading === s.idx ? "Memuat…" : s.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Local History Tray */}
        <section id="historySection" className="mt-10">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-[19px] font-extrabold tracking-[-0.03em]">Terakhir</h2>
              <p className="text-xs text-[var(--muted)]">Hanya di perangkat ini — tidak diunggah ke mana pun.</p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--danger)]"
              >
                Hapus semua
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">Belum ada — hasil bersihmu akan muncul di sini.</p>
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
                        aria-label={`Unduh ${h.name}`}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[var(--brand)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHistory(h.id)}
                        aria-label={`Hapus ${h.name}`}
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
          <h2 className="mb-3 text-[19px] font-extrabold tracking-[-0.03em]">Sering ditanya</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FAQS.map(f => (
              <details
                key={f.q}
                className="group rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4"
              >
                <summary className="flex min-h-[50px] cursor-pointer list-none items-center justify-between gap-3 py-3 text-[13.5px] font-bold">
                  <span>{f.q}</span>
                  <span className="text-base font-bold text-[var(--brand)] transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pb-4 text-[13px] leading-relaxed text-[var(--muted)]">{f.a}</p>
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
