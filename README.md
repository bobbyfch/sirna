# Sirna v2

Hapus label & metadata AI dari foto dan video — **100% lokal di browser**.

Taruh file. Beres. Unduh.

## Tech Stack (2027-ready, 100% Static)

- **React 19** + **TypeScript (`strict: true`)**
- **Vite 8** + **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Lucide React** (tree-shaken) + **JSZip** (lazy-loaded hanya saat unduh batch ZIP)
- **Cloudflare Workers Static Assets** (`wrangler.jsonc` → `./dist`, custom domain `sirna.limaraya.com`)
- **Zero backend, zero telemetry, zero AI model downloads** — 0 KB data keluar dari perangkat.

## Fitur Inti

1. **Bersihkan (One-Click)** — memindai & menghapus label/metadata AI (C2PA / Content Credentials di JPEG/PNG/WebP/MP4, EXIF, XMP, IPTC, GPS, chunk teks PNG berisi prompt/seed) dengan profil **Label** (lossless), **Privasi**, atau **Deep**, plus **Smart Compress** target ukuran (`< 1 MB`, `< 500 KB`, `< 200 KB`) via binary search kualitas Canvas & dekoder **HEIC/HEIF** universal (*lazy-loaded*).
2. **Sensor Privasi Instan** — mode **Sensor** (0 KB dependensi) untuk **Blur**, **Pixelate**, atau **Hitamkan** wajah, plat nomor, NIK, atau chat sensitif (dengan Undo/Reset + deteksi wajah progresif native browser jika didukung), di-render permanen tanpa metadata.
3. **C2PA X-Ray** — mengekstrak `claim_generator`, jenis sumber (`digitalCapture` kamera asli vs `trainedAlgorithmicMedia` AI), dan riwayat aksi edit, disertai catatan jujur 2 lapis deteksi AI 2026.
4. **Pembersih Metadata PDF, Office & Audio** — bersihkan metadata **PDF** (`Author`, `Creator`, `Producer`, `ModDate`, XMP + peringatan anotasi/lampiran via lazy `pdf-lib`), **Office** (`DOCX`/`XLSX`/`PPTX` via lazy `jszip`), dan **Audio** lossless (`MP3`, `WAV`, `M4A`).
5. **Pembersih Teks AI (Unicode Tak Terlihat)** — deteksi & hapus karakter zero-width, bidi control, dan Unicode tag tersembunyi 100% lokal di browser.
6. **Edit Metadata & Hapus Watermark Gemini** — edit in-place EXIF/PNG/GPS (`src/metaedit.ts`), pemulihan sparkle Gemini via reverse-alpha blending (`src/revalpha.ts`), ekstraktor prompt AI, Compare Split-Curtain, Zoom 100%, Global Paste (`⌘V`), Batch ZIP, & History Lokal.

## Struktur Proyek

- `index.html` — entry shell dengan Meta SEO 2027, Open Graph, Twitter Card, PWA, dan JSON-LD (`WebApplication`).
- `src/App.tsx` — orchestrator React 19 (mode beranda, antrean file, auto-clean, versi, sensor, history, shortcut keyboard `⌘S`/`⌘C`/`⌘V`/`⌘Z`).
- `src/components/` — `HomeView.tsx`, `Workbench.tsx`, `RedactionCanvas.tsx`, `BrandChip.tsx`, `MetadataHost.tsx`.
- `src/engine/` — `brands.ts`, `cleaner.ts`, `media.ts`, `redact.ts`, `pdf.ts` (lazy), `audio.ts` (lazy), `office.ts` (lazy), `heic.ts` (lazy), `textclean.ts`.
- `src/inspection.ts`, `src/jejak.ts`, `src/metaedit.ts`, `src/revalpha.ts`, `src/watermark.ts`, `src/history.ts`, `src/sample.ts` — engine biner murni 100% lokal.
- `public/` — `assets/logo.svg` (*Dissolving Frame*), `og-image.png`, ikon PWA, `manifest.webmanifest`, `sw.js` (`sirna-v7`), `robots.txt`, `sitemap.xml`, `404.html`, `_headers`.

## Perintah

```bash
npm install
npm run dev              # Vite dev server (HMR)
npm run verify           # check + tsc --noEmit (strict) + unit test + vite build + security guard + dist test
npm run test:responsive  # Playwright Chromium E2E (320px - 1920px)
npm run deploy:ci        # Cloudflare Workers deploy (via Workers Builds di main)
```
