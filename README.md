<div align="center">

<img src="public/assets/logo.svg" alt="Sirna Logo" width="84" height="84" />

# Sirna

### Hilangkan jejak. Sirna tak berbekas.

Ruang privasi tanpa jejak (**Zero-Trace Airlock**) **100% lokal di browser** untuk melucuti semua jejak digital sebelum file atau teks dibagikan: **hapus EXIF, GPS, C2PA & AIGC**, scrub `moov/tkhd/mdhd` MP4/MOV tanpa re-encode, **sanitasi SVG & FLAC lossless**, **sensor Blur default + Hitam Pekat (`#050506`) dengan kanvas Zoom/Pan**, **Vault & Restore prompt LLM multi-turn di RAM**, **mode RAM-Only default + Hanguskan Sesi 1-klik**, serta **olah PDF/Office/Audio**, semuanya di perangkat tanpa 1 byte pun keluar.

<p>
  <a href="https://sirna.limaraya.com/">
    <img src="https://img.shields.io/badge/Resmi-sirna.limaraya.com-111114?style=for-the-badge&logo=cloudflareworkers&logoColor=white" alt="Buka Sirna Resmi" />
  </a>
  <a href="https://github.com/bobbyfch/sirna">
    <img src="https://img.shields.io/badge/Lisensi-GNU_AGPL--3.0-111114?style=for-the-badge&logo=github&logoColor=white" alt="GNU AGPL-3.0" />
  </a>
  <img src="https://img.shields.io/badge/Airgap-100%25_Lokal_(0_KB_Keluar)-0F7B55?style=for-the-badge" alt="100% Lokal" />
</p>

<p>
  <img src="https://img.shields.io/badge/Edisi-Zero--Trace_Des_2026-111114?style=flat-square" alt="Update Desember 2026" />
  <img src="https://img.shields.io/badge/Media-JPG_·_PNG_·_WebP_·_HEIC_·_SVG_·_MP4/MOV-2C2B28?style=flat-square" alt="Foto SVG dan Video" />
  <img src="https://img.shields.io/badge/Sensor_%26_Vault_LLM-Blur_·_Zoom/Pan_·_RAM--Only-2C2B28?style=flat-square" alt="Sensor Blur dan Vault LLM" />
  <img src="https://img.shields.io/badge/Dokumen_%26_Audio-PDF_·_Office_·_MP3/WAV/M4A/FLAC-2C2B28?style=flat-square" alt="Dokumen dan Audio" />
  <img src="https://img.shields.io/badge/Bahasa-ID_%7C_EN-2C2B28?style=flat-square" alt="Bilingual ID dan EN" />
</p>

<br />

<a href="https://sirna.limaraya.com/">
  <img src="public/assets/og-image.png" alt="Pratinjau Sirna, ruang privasi tanpa jejak 100% lokal di browser" width="760" />
</a>

</div>

---

## Pembaruan Zero-Trace Privacy Airlock (Desember 2026)

- **Obsidian Monochrome + Live Airgap Audit (`#airgapPill`) + Origin Guard**: lencana interaktif yang memeriksa real-time status Service Worker, `0 KB` unggahan jaringan, dan kebijakan `RAM-Only`, lengkap dengan **Official-Origin Guard** 100% lokal (`sirna.limaraya.com`), tombol **Hanguskan Sesi (`Burn`)** / shortcut `2×Esc`, dan **Auto-Burn timer** yang menghancurkan seluruh Blob URL, cache state, riwayat IndexedDB, dan Vault LLM seketika.
- **Mode RAM-Only Default (`ephemeralToggle`) & Auto-Sirna**: secara bawaan `0 byte` riwayat ditulis ke penyimpanan persisten browser (opsi riwayat IndexedDB hanya aktif bila dinyalakan), plus opsi **Auto-Sirna** agar file yang dijatuhkan langsung dibersihkan & diunduh acak hex.
- **Scrubbing Mendalam Foto, Vektor, Video & Audio**:
  - **JPEG/PNG/WebP/SVG**: hapus entropy-safe semua penanda APP/COM hingga progressive multi-SOS dan potong **payload tersembunyi pasca-EOI (Motion Photo / Google Pixel)**; opsi strip ketat chunk ancillary PNG (hanya `IHDR/PLTE/IDAT/IEND/tRNS`); pembersihan flag `VP8X` & blok `EXIF/XMP/ICCP/C2PA/JUMB` WebP tanpa re-encode; sanitasi XML SVG (termasuk `<iframe>`/`<object>`/`<embed>`, `vbscript:`/`data:text/html`, serta URL piksel pelacak CSS `url(http...)`); serta injeksi noise **±1 LSB anti-steganalisis** pada **Mode Total (`deep`)**.
  - **MP4 / MOV**: parsing hierarkis membuang atom `udta/meta/uuid/free/skip` hingga di dalam `moov/trak/mdia` (termasuk box 64-bit `size === 1`), mengenolkan timestamp kamera (`mvhd/tkhd/mdhd`), dan mem-patch offset `stco/co64`.
  - **FLAC / M4A / MP3 / WAV**: pembersih lossless blok metadata FLAC (`Vorbis Comment`, `Picture`, `Application`, `Cuesheet`, `Padding`), dukungan atom M4A 64-bit, serta samarkan suara 4-tahap (95 Hz high-pass, dual peaking formants, filter anti-ultrasonik 15,5 kHz, noise floor -68 dBFS).
- **Nama File Acak Hex & ZIP Anonim**: mode penamaan default menghasilkan nama acak kriptografis **10-hex** tanpa nama asli, ekstensi ganda, maupun timestamp; ekspor ZIP menggunakan nama `clean-<hex>.zip` dan tanggal entri seragam `1980-01-01`.
- **Vault Prompt & Log LLM Multi-Turn di RAM**: sebelum menempel teks kode, log error, atau dokumen ke ChatGPT/Claude/Gemini, samarkan NIK, HP, email, secret API (`sk-*`, `AKIA*`, GitHub PAT, Stripe, Slack, Bearer, JWT, Private Key, `.env`), IPv4, MAC, dan kata kunci kustom menjadi placeholder unik bebas bentrok lintas prompt di RAM—lalu pulihkan balasan LLM kembali ke data asli.
- **PDF & Office Ekstrem**: selain metadata/Author, PDF melucuti `EmbeddedFiles`, `JavaScript`, `OpenAction`, `AA`, `PieceInfo`, `SpiderInfo`, dan trailer `Document ID` (tercatat resmi di laporan penghapusan); Office (`DOCX/XLSX/PPTX`) membersihkan EXIF gambar di `*/media/*`, `people.xml`, `w:date`, `w:rsid*`, komentar, printer settings, catatan presenter PPT, memberi peringatan sheet Excel tersembunyi, dan mengenolkan tanggal ZIP ke `1980-01-01`.
- **Deteksi Metadata AI 2 Lapis & AI Agent Discovery (Des 2026)**: mengenali jejak **GPT Image 2**, **Google Nano Banana 2.1 / Gemini Omni / Veo 3**, **Alibaba Wan 3.0 / Qwen** (`AIGC` / `ContentProducer`), **ByteDance Seedream / Dreamina / Seedance**, **Microsoft MAI-Image**, **Meta Muse**, **xAI Grok Imagine**, **FLUX 3**, **fal.ai**, **Runway Gen-4.5**, **Kling**, **Luma Ray 3**, **MiniMax H3 / Hailuo**, dan **PixVerse**, serta menyediakan `/llms.txt`, `/llms-full.txt`, `/.well-known/agent-card.json`, dan browser-native **WebMCP** (`document.modelContext`) baca-saja.

---

## Fitur Utama

### 1. Ruang Sirnakan (`Bersihkan`) — Sanitasi File & Nama Acak Hex
- **3 Mode Profil**:
  - **Ringan (`label`)**: hapus label AI & C2PA tanpa menyentuh kualitas visual.
  - **Strip (`privacy`, Default)**: hapus total GPS, kamera, EXIF, Motion Photo, `moov/tkhd/mdhd` video, skrip SVG, `EmbeddedFiles/JavaScript` PDF, EXIF media Office, & tag FLAC secara lossless jika memungkinkan.
  - **Total (`deep`)**: re-encode piksel bersih + ±1 LSB anti-stego pada gambar, flatten anotasi PDF, dan sanitasi agresif.
- **Nama File Acak Hex (Default)**: seluruh unduhan otomatis dinamai ulang acak 10-hex kriptografis tanpa nama asli dan tanpa mencantumkan merek aplikasi.
- **Smart Compress 1-Klik & Batch**: patokan `< 200 KB` (SSCASN/CPNS), `< 500 KB` (WA/Kampus), `< 1 MB` (Portal Kerja), ekspor PDF 0-metadata, serta **Resi Privasi Sirna PNG (`SHA-256` + segel keaslian `sirna.limaraya.com`)**.

### 2. Sensor Cerdas, Scan Dokumen, OCR & Pas Foto (`Sensor & Blur`)
- **Sensor Blur Default + Pilihan Anti-Deblur**: menutup wajah, NIK, nomor rekening, dan QR dengan **Blur** secara default (serta opsi **Pixel**, **Hitam Pekat `#050506`** anti-rekonstruksi untuk angka sensitif, dan **Emoji**), plus kanvas interaktif berfitur **Zoom & Pan** (wheel, pinch, Spasi+geser, pintasan `+/-`/`0`).
- **1-Klik Pindai Otomatis + Watermark Verifikasi**: wajah, QR Code (+ **Cek Isi QR Offline**), NIK/HP/Email/Plat via OCR lokal berpresisi kata, template `e-KTP` berjangkar wajah & kolom nilai, `Kartu Bank`, `Resi Paket` (Auto-Crop & Auto-Straighten), `Bukti Transfer`, dan `Chat WA / DM`.
- **Scan Dokumen & Pas Foto**: perbaiki foto kertas tanpa watermark (Warna/BW), Hapus Background PNG Transparan, serta Pas Foto Merah (`#C8102E`) & Biru (`#0057B8`) lokal.

### 3. PDF, Office & Audio Lokal (`Dokumen & Audio`)
- **PDF 100% Lokal**: hapus metadata, `EmbeddedFiles`, `JavaScript`, `OpenAction`, `PieceInfo`, & trailer `ID`; **Gabung PDF & gambar**, **Pisah/Ambil halaman** (`1-3, 5`), **Putar `90°`/`180°`**, **Watermark Verifikasi PDF**, dan **Tanda Tangan PDF Lokal**.
- **Office (`DOCX`, `XLSX`, `PPTX`)**: hapus penulis, perusahaan, komentar, `people.xml`, `w:rsid*`, catatan presenter PPT, EXIF gambar tertanam di dalam arsip Office, dan setel ulang timestamp ZIP ke `1980-01-01`.
- **Audio (`MP3`, `WAV`, `M4A`, `FLAC`)**: pembersihan tag lossless + **Samarkan Suara 4-Tahap** (*Berat / Sedang / Tinggi*) di Web Audio.

### 4. Vault AI & Cek Link (`Vault AI & Link`)
- **Vault & Restore Prompt/Log LLM (RAM-Only)**: anonimkan PII, API key, token, IPv4, & kata kunci kustom secara konsisten lintas prompt sebelum dikirim ke LLM cloud; tabel pemetaan hanya hidup di RAM dan langsung hilang saat sesi ditutup atau dibakar.
- **Pembersih Teks & Pelacak Link Offline**: hapus karakter Unicode tak terlihat, buang parameter pelacak (`igsh`, `si`, `utm_*`, `fbclid`, `sp_atk`, dll.), dan tandai tautan `.APK`/phishing/shortlink offline.

---

## Lisensi, Hak Merek & Perlindungan Anti-Mirror

- **Lisensi Kode Sumber (`LICENSE`)**: **GNU Affero General Public License v3.0 (GNU AGPL-3.0)** — setiap fork atau layanan web publik yang memodifikasi Sirna wajib membuka seluruh kode sumber hasil modifikasinya sesuai AGPL-3.0 Pasal 13, serta tetap patuh pada lisensi komponen pihak ketiga ([`NOTICE`](NOTICE)).
- **Perlindungan Merek (`TRADEMARKS.md`)**: Nama **Sirna**, logo **Dissolving-Frame**, `og-image.png`, domain resmi `https://sirna.limaraya.com/`, serta segel terverifikasi pada Resi Privasi dilindungi terpisah untuk Bobby Fajar Christian / Limaraya. Fork publik wajib mengganti nama, logo, dan URL kanonik agar tidak menyesatkan pengguna.
- **Runtime Official-Origin Guard & Anti-Hotlink**: Sirna memverifikasi hostname & status iframe secara 100% lokal di browser (tanpa panggilan jaringan apa pun), memberi peringatan merah otomatis jika dibuka di domain mirror/tiruan, menandai Resi Privasi tiruan sebagai `UNOFFICIAL MIRROR`, mematikan source map produksi, serta memasang header `Cross-Origin-Resource-Policy: same-origin` pada bundle JS, WASM, model ML, dan Service Worker.

---

> [!NOTE]
> **Transparansi Privasi & Batas Teknis (2 Lapis Deteksi AI + Forensik)**
> - **100% Airgap Lokal**: 0 KB file atau prompt dikirim ke server, tanpa akun, tanpa telemetri, default RAM-only tanpa IndexedDB, dan kode sumber terbuka di [github.com/bobbyfch/sirna](https://github.com/bobbyfch/sirna). Semua model WASM/ONNX (wajah, latar, OCR) di-host sendiri (`'self'`) dan dimuat lazy.
> - **Lapis 1 (Metadata, C2PA, EXIF, AIGC, Atom MP4, Skrip PDF)**: dideteksi dan dihapus tuntas oleh Sirna.
> - **Lapis 2 (Watermark piksel/gelombang seperti SynthID & Voiceprint Biometrik)**: watermark yang menyatu di sinyal gambar/audio tidak dapat dibuktikan dari metadata dan **tidak dijamin hilang 100%**; fitur Samarkan Suara juga menurunkan identifikasi pendengaran manusia/detektor dasar tanpa mengklaim kebal analisis voiceprint biometrik canggih.
> - **Sensor Hitam vs Blur/Pixel**: hanya sensor blok **Hitam Pekat (`#050506`)** yang menghancurkan piksel sensitif secara permanen. Mode Blur/Pixel tetap dapat direkonstruksi pada area pola teks/angka berulang (*deblurring/unpixelation*).

---

## Tech Stack

<p align="left">
  <img src="https://img.shields.io/badge/React_19-111114?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-111114?style=for-the-badge&logo=typescript&logoColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite_8-111114?style=for-the-badge&logo=vite&logoColor=646CFF" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-111114?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-111114?style=for-the-badge&logo=cloudflareworkers&logoColor=F38020" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Playwright-111114?style=for-the-badge&logo=playwright&logoColor=2EAD33" alt="Playwright" />
</p>

---

<details>
<summary><strong>Untuk Pengembang (Menjalankan & Memverifikasi Secara Lokal)</strong></summary>

<br />

```bash
git clone https://github.com/bobbyfch/sirna.git
cd sirna
npm install
npm run dev              # Jalankan server lokal (HMR)
npm run verify           # Typecheck strict, unit test, production build & audit aset
npm run test:responsive  # Pengujian responsif Playwright (320px - 1920px)
```

</details>

---

<div align="center">
  <sub>© 2026 Bobby Fajar Christian · <a href="https://sirna.limaraya.com/">sirna.limaraya.com</a> · <a href="https://github.com/bobbyfch/sirna">GitHub (GNU AGPL-3.0)</a> · <a href="TRADEMARKS.md">Kebijakan Merek</a> · <a href="https://limaraya.com/">limaraya.com</a></sub>
</div>
