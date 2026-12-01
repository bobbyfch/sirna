# Sirna v2

**Lebih sedikit jejak. Lebih banyak kendali.**  
Suite privasi media & dokumen **100% lokal di browser** — tanpa unggah server, tanpa akun, tanpa telemetri, dan tanpa unduhan model AI.

> **Live**: [sirna.limaraya.com](https://sirna.limaraya.com/) · **0 KB data keluar dari perangkat**

---

## Mengapa Sirna?

File modern menyimpan jauh lebih banyak informasi daripada yang terlihat: koordinat GPS rumah di EXIF, prompt AI di chunk PNG, manifest C2PA, nama penulis & perusahaan di PDF/DOCX, hingga karakter Unicode tak terlihat di teks. Sirna membersihkan semuanya secara lokal, langsung di perangkatmu — dan secara jujur melewati pemrosesan jika file memang sudah bersih.

## Fitur Utama

| Alat | Kemampuan | Dependensi / Muatan |
| --- | --- | --- |
| **Bersihkan (1-Klik)** | Pindai & hapus EXIF, GPS, XMP, IPTC, C2PA, dan prompt AI pada **JPG, PNG, WebP, HEIC/HEIF, MP4, MOV**. File yang sudah bersih otomatis dilewati tanpa re-encode. | Pure TypeScript (0 KB) + *lazy* `heic-to` hanya saat decode HEIC non-native |
| **Sensor Privasi** | **Blur**, **Pixelate**, atau **Hitamkan** wajah, plat nomor, NIK, atau chat sensitif langsung di atas gambar (Undo `⌘Z` / Reset + deteksi wajah progresif native `FaceDetector` jika browser mendukung). | Pure Canvas 2D (0 KB) |
| **C2PA X-Ray** | Ekstrak `claim_generator`, bedakan kamera asli (`digitalCapture`) vs AI generatif (`trainedAlgorithmicMedia`), serta riwayat aksi edit (`c2pa.created`, `c2pa.cropped`, dll.). | Pure Binary Scanner (0 KB) |
| **Dokumen & Audio** | Hapus metadata **PDF** (`Author`, `Creator`, `Producer`, `ModDate`, XMP + peringatan anotasi/lampiran), **Office** (`DOCX`, `XLSX`, `PPTX`), dan **Audio lossless** (`MP3` ID3/APE, `WAV` RIFF/C2PA, `M4A` atom + offset `stco`/`co64`). | *Lazy* `pdf-lib`, *lazy* `jszip`, pure Audio TS (0 KB) |
| **Smart Compress** | Preset target ukuran 1-klik (`Asli`, `< 1 MB`, `< 500 KB`, `< 200 KB`) dengan *binary search* kualitas lokal pada Canvas. | Pure Canvas 2D (0 KB) |
| **Teks AI (Unicode)** | Deteksi & hapus karakter tak terlihat (`U+200B`, `U+200D`, bidi controls, Unicode Tag block) serta normalisasi spasi khusus (`U+202F`, NBSP). | Pure TypeScript (0 KB) |
| **Edit Metadata & Watermark** | Edit in-place EXIF/PNG/GPS (`src/metaedit.ts`), hapus sparkle Gemini via reverse-alpha blending (`src/revalpha.ts`), Compare Split-Curtain, Zoom 100%, Batch ZIP, & History lokal (IndexedDB, maks 20 foto). | Pure TypeScript + *lazy* `jszip` |

---

## Kejujuran Teknis: 2 Lapis Deteksi AI (2026)

Sirna memegang prinsip transparansi penuh terhadap batas teknis:

1. **Lapis 1 — Metadata & Wadah Tersemat (C2PA, EXIF, XMP, Prompt PNG, Tag PDF/Office/Audio)**: dapat dideteksi dan dihapus tuntas 100% lokal oleh Sirna.
2. **Lapis 2 — Watermark Sinyal / Piksel / Gelombang (seperti SynthID)**: tertanam di dalam data piksel atau frekuensi audio sehingga **tidak dapat dideteksi dari metadata dan tidak dijamin hilang 100%**. Sirna tidak pernah mengklaim menghapus watermark sinyal secara total.

---

## Stack & Arsitektur

- **Frontend**: React 19 + TypeScript (`strict: true`) + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`)
- **Desain**: Apple HIG *flow-first* + **Liquid Glass (WWDC 2026)** pada navigation/control chrome dengan fallback opaque (`prefers-reduced-transparency` & `prefers-contrast`) + palet **Obsidian & Sirna Vermilion** (`#FAF9F6` / `#0E0E0D` / `#E8452C`) + `Plus Jakarta Sans Variable`
- **Code Splitting**: Bundle awal tetap ramping (~109 kB gzip); `pdf-lib`, `jszip`, `heic-to`, `audio`, `office`, `watermark`, dan `sample` dimuat dinamis (`import()`) hanya saat digunakan
- **Hosting**: Cloudflare Workers Static Assets (`wrangler.jsonc` → `./dist`, deploy otomatis dari `main`)

```text
src/
├── App.tsx                  # Orchestrator (antrean, skip-clean cerdas, versi, shortcut)
├── inspection.ts            # Inspektor biner, C2PA X-Ray, verdict AI vs kamera vs bersih
├── components/
│   ├── HomeView.tsx         # Tool-first segmented picker, dropzone tunggal, contoh semua format
│   ├── Workbench.tsx        # Darkroom stage, 4-tool rail, inspektor privasi & C2PA X-Ray
│   ├── RedactionCanvas.tsx  # Overlay Pointer Events untuk Sensor Privasi
│   ├── BrandChip.tsx        # Chip logo resmi generator AI
│   └── MetadataHost.tsx     # Bridge editor metadata EXIF/PNG in-place
└── engine/
    ├── brands.ts            # Signature generator AI 2026–2027 (tanpa false-positive kamera C2PA)
    ├── cleaner.ts           # Pembersih lossless/deep, Smart Compress, video MP4/MOV
    ├── redact.ts            # Render Blur / Pixelate / Hitamkan + native FaceDetector
    ├── pdf.ts               # Lazy PDF metadata scrubber + peringatan anotasi/lampiran
    ├── office.ts            # Lazy DOCX/XLSX/PPTX metadata scrubber (JSZip)
    ├── audio.ts             # Lossless MP3/WAV/M4A scrubber (stco/co64 safe)
    ├── heic.ts              # Universal HEIC/HEIF decoder (native → lazy heic-to)
    ├── textclean.ts         # Pembersih karakter Unicode tak terlihat
    └── media.ts             # Export, clipboard, penamaan, batch ZIP
```

---

## Pengembangan & Verifikasi

```bash
npm install
npm run dev              # Vite dev server (HMR)
npm run verify           # check + tsc --noEmit (strict) + 29+ unit test + build + security guard + dist test
npm run test:responsive  # Playwright Chromium E2E across 320px–1920px viewports
npm run deploy:ci        # Cloudflare Workers deploy (otomatis via Workers Builds di branch main)
```

---

© 2026 Bobby Fajar Christian · [limaraya.com](https://limaraya.com/)
