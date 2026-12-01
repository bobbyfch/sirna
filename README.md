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

1. **Bersihkan (One-Click)** — memindai & menghapus label/metadata AI (C2PA / Content Credentials di JPEG/PNG/WebP/MP4, EXIF, XMP, IPTC, GPS, chunk teks PNG berisi prompt/seed) dengan profil **Label** (lossless), **Privasi**, atau **Deep**, plus preset cepat (*Lossless*, *WA / X*, *Maksimal*).
2. **Edit Metadata** — lihat, edit in-place, dan hapus field EXIF/PNG/GPS secara lokal (`src/metaedit.ts`).
3. **Hapus Watermark Gemini** — pemulihan piksel sparkle Gemini via reverse-alpha blending (`src/revalpha.ts`, `src/watermark.ts`, MIT) tanpa coret manual.
4. **Ekstraktor Prompt AI & Logo Generator Asli** — menampilkan logo resmi generator yang terdeteksi (OpenAI, Midjourney, Gemini, Firefly, FLUX, Stable Diffusion, Sora, Runway, Veo, Kling, Luma, dll.) dan 1-klik **Salin prompt**.
5. **Compare Split-Curtain, Zoom 100%, Global Paste (`⌘V`), Batch ZIP, & History Lokal** (IndexedDB perangkat, maks 20 foto).

## Struktur Proyek

- `index.html` — entry shell dengan Meta SEO 2027, Open Graph, Twitter Card, PWA, dan JSON-LD (`WebApplication`).
- `src/App.tsx` — orchestrator React 19 (antrean file, auto-clean, versi, history, shortcut keyboard `⌘S`/`⌘C`/`⌘V`).
- `src/components/` — `HomeView.tsx`, `Workbench.tsx`, `BrandChip.tsx`, `MetadataHost.tsx`.
- `src/engine/` — `brands.ts` (signature 2026–2027 + logo), `cleaner.ts` (PNG/JPEG/MP4/MOV cleaner), `media.ts` (export, clipboard, ZIP).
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
