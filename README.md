<div align="center">

<img src="public/assets/logo.svg" alt="Sirna Logo" width="84" height="84" />

# Sirna

### Bersihkan file sebelum dibagikan.

Alat privasi harian 100% lokal di browser: hapus metadata EXIF, GPS, C2PA, dan label AI (termasuk standar `AIGC` & model terbaru Desember 2026), sensor **e-KTP / bukti transfer / chat WA** otomatis, **scan dokumen tanpa watermark**, **cek isi QR & link `.APK`/phishing offline**, **pas foto merah/biru**, hingga **olah PDF & samarkan suara**, semuanya langsung di perangkat tanpa upload.

<p>
  <a href="https://sirna.limaraya.com/">
    <img src="https://img.shields.io/badge/Buka_Sirna-sirna.limaraya.com-1D5BFF?style=for-the-badge&logo=cloudflareworkers&logoColor=white" alt="Buka Sirna" />
  </a>
  <a href="https://github.com/bobbyfch/sirna">
    <img src="https://img.shields.io/badge/Open_Source-GitHub-111113?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Repository" />
  </a>
  <img src="https://img.shields.io/badge/Privasi-100%25_Lokal_(0_KB_Diunggah)-158059?style=for-the-badge" alt="100% Lokal" />
</p>

<p>
  <img src="https://img.shields.io/badge/Update-Desember_2026-1D5BFF?style=flat-square" alt="Update Desember 2026" />
  <img src="https://img.shields.io/badge/Foto_%26_Video-JPG_·_PNG_·_WebP_·_HEIC_·_MP4-2C2B28?style=flat-square" alt="Foto dan Video" />
  <img src="https://img.shields.io/badge/Sensor_%26_Scan-e--KTP_·_Scan_Dokumen_·_QR_Inspector-2C2B28?style=flat-square" alt="Sensor dan Scan" />
  <img src="https://img.shields.io/badge/Dokumen_%26_Audio-PDF_·_Office_·_MP3/WAV/M4A-2C2B28?style=flat-square" alt="Dokumen dan Audio" />
  <img src="https://img.shields.io/badge/Bahasa-ID_%7C_EN-2C2B28?style=flat-square" alt="Bilingual ID dan EN" />
</p>

<br />

<a href="https://sirna.limaraya.com/">
  <img src="public/assets/og-image.png" alt="Pratinjau Sirna, alat privasi file 100% lokal di browser" width="760" />
</a>

</div>

---

## Pembaruan Terbaru (Desember 2026)

- **Deteksi Metadata AI & Standar `AIGC` Terbaru (Des 2026)**: mengenali jejak metadata dari **GPT Image 2**, **Google Nano Banana 2.1 / Gemini Omni / Veo 3**, **Alibaba Wan 3.0 / Qwen** (termasuk blok metadata implisit `AIGC` / `ContentProducer` / `ProduceID`), **ByteDance Seedream / Dreamina / Seedance**, **Microsoft MAI-Image**, **Meta Muse**, **xAI Grok Imagine**, **FLUX 3**, **fal.ai**, **Runway Gen-4.5**, **Kling**, **Luma Ray 3**, **MiniMax H3 / Hailuo**, dan **PixVerse**.
- **Scan Dokumen Tanpa Watermark**: menjernihkan foto kertas, struk, atau dokumen yang gelap/kekuningan agar putih bersih seperti hasil scanner (mode Warna & Hitam-Putih) langsung di browser.
- **Cek Isi QR & Cek Link Mencurigakan Offline**: membaca isi QR Code sebelum dibuka dan menandai link `.APK` palsu, domain tiruan, atau shortlink tanpa request ke internet.
- **Smart Batch Compress**: kompres banyak foto sekaligus ke patokan **`< 200 KB` (SSCASN / CPNS)** atau **`< 500 KB` (WA / Kampus)**.
- **Resi Privasi Anonim (PNG + SHA-256)**: bukti pembersihan bergambar dengan sidik jari kriptografi `SHA-256` lokal tanpa menyertakan data pribadi.
- **Identitas Electric Cobalt (`#1D5BFF`) & Offline PWA**: tampilan baru Light/Dark OLED, switcher `ID | EN`, dan dukungan offline penuh lewat Service Worker.

---

## Fitur Utama

### 1. Bersihkan Foto & Video + Smart Batch Compress
- Menghapus **lokasi GPS**, informasi kamera, tanggal, **prompt AI**, wadah **Content Credentials (C2PA)**, dan penanda standar **`AIGC`** secara lokal.
- **Dukungan HEIC/HEIF iPhone universal** di Chrome, Edge, Firefox, maupun Safari.
- **Otomatis lewati file yang sudah bersih**: tidak menyentuh atau mengompres ulang file yang sudah bebas metadata dan label AI.
- **Smart Compress 1-Klik & Batch**: patokan ukuran **`< 200 KB` (SSCASN / CPNS)**, **`< 500 KB` (WA / Kampus)**, dan **`< 1 MB` (Portal Kerja)**, plus tombol **Simpan jadi PDF** (0 metadata) dan **Resi Privasi PNG (`SHA-256`)**.

### 2. Sensor Privasi, Scan Dokumen, OCR & Pas Foto
- **Sub-tab Sensor**:
  - **1-Klik Pindai Otomatis** untuk **Wajah**, **QR Code**, serta **NIK, No. HP, Email & Plat Nomor (OCR)** secara lokal.
  - **Cek Isi QR Offline**: dekode isi QR Code langsung di browser untuk memeriksa tujuan tautan/QRIS sebelum dibuka.
  - **Template Dokumen & Screenshot**: `e-KTP`, `Kartu Bank`, `Resi Paket` (dengan **Auto-Crop & Auto-Straighten**), serta `Bukti Transfer` dan `Chat WA / DM`.
  - **Watermark Verifikasi Anti-Penyalahgunaan**: preset 1-klik (**Verifikasi**, **Lamar Kerja**, **Bank**, **Sewa Kos**, **CPNS**) dengan pilihan ketebalan **Tipis / Sedang**.
  - **Tuning Penuh di Canvas**: kotak sensor bebas digeser, di-resize dari 4 sudut, diatur intensitas Blur/Pixel, atau diganti gaya (**Blur**, **Pixel**, **Hitam**, **Emoji**).
- **Sub-tab Scan & OCR**:
  - **Scan Dokumen Tanpa Watermark**: perbaiki bayangan dan warna kertas kekuningan jadi putih tajam (Warna atau Hitam-Putih).
  - **Salin Teks dari Gambar (OCR Lokal)**: ekstrak teks langsung dari foto/dokumen tanpa upload, lengkap dengan tombol **Sensor PII**.
- **Sub-tab Pas Foto**:
  - **Hapus Background (PNG Transparan)**, **Blur Latar**, **Pas Foto Merah (`#C8102E`)**, dan **Pas Foto Biru (`#0057B8`)** secara lokal.

### 3. PDF, Office & Audio Lokal (Tanpa Upload)
- **PDF Lengkap 100% Lokal**: bersihkan *Author/Creator/Producer/XMP* & anotasi, **Gabung PDF & gambar**, **Pisah / Ambil halaman** (`1-3, 5`), **Putar halaman `90°`/`180°`**, **Watermark Verifikasi PDF**, hingga **Tanda Tangan PDF Lokal**.
- **Office (`DOCX`, `XLSX`, `PPTX`)**: hapus penulis, perusahaan, komentar dokumen, dan anonimkan nama penulis **Track Changes**.
- **Audio (`MP3`, `WAV`, `M4A`)**: hapus tag ID3/C2PA tanpa menurunkan kualitas suara, plus **Samarkan Suara** dengan pilihan pitch (**Berat**, **Sedang**, **Tinggi**) via Web Audio.

### 4. Teks & Link (Bersihkan Teks AI, Sensor PII & Cek Link)
- Hapus karakter Unicode tak terlihat (*zero-width space*, spasi khusus, tag tersembunyi) dalam 1 klik.
- **Hapus Pelacak Link Otomatis**: bersihkan parameter pelacak (`igsh`, `si`, `utm_*`, `fbclid`, `sp_atk`, `xptdk`, `extParam`, `s`/`t`) dari link Instagram, TikTok, YouTube, Shopee, Tokopedia, dan X.
- **Cek Link Mencurigakan Offline**: tandai otomatis tautan `.APK`, domain tiruan, atau shortlink berisiko.
- **Auto-Sensor Teks Sensitif**: tutupi **NIK, No. HP, Email, NPWP, Plat Nomor, Kartu & API Key** sebelum ditempel ke AI atau media sosial.

---

## Format yang Didukung

| Kategori | Format & Kemampuan |
| --- | --- |
| **Foto** | `JPG` · `PNG` · `WebP` · `HEIC` / `HEIF` (iPhone) · `AVIF` · `TIFF` · Ekspor ke `PDF` bersih & `Resi Privasi PNG` |
| **Video** | `MP4` · `MOV` · `WebM` |
| **Dokumen** | `PDF` (bersihkan, gabung, pisah, putar, watermark, tanda tangan) · `DOCX` · `XLSX` · `PPTX` |
| **Audio** | `MP3` · `WAV` · `M4A` (lossless clean + samarkan suara) |
| **Teks & Link** | Pembersih Unicode AI · Auto-Sensor PII · Hapus Pelacak URL · Cek Link `.APK` / Phishing |

---

> [!NOTE]
> **Transparansi Privasi & Batas Teknis (2 Lapis Deteksi AI)**
> - **100% di perangkatmu**: 0 KB file diunggah ke server, tanpa akun, tanpa pelacakan/analitik, dan kode sumber terbuka di [github.com/bobbyfch/sirna](https://github.com/bobbyfch/sirna). Semua model lokal (wajah, latar belakang, OCR) di-host sendiri (*self-hosted*) dan hanya dimuat saat tombolnya diklik.
> - **Lapis 1 (Metadata, C2PA, EXIF, AIGC)**: dideteksi dan dihapus tuntas oleh Sirna.
> - **Lapis 2 (Watermark piksel/gelombang seperti SynthID)**: tertanam di dalam sinyal gambar/audio sehingga tidak dapat dideteksi dari metadata dan **tidak dijamin hilang 100%**.

---

## Tech Stack

<p align="left">
  <img src="https://img.shields.io/badge/React_19-111113?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-111113?style=for-the-badge&logo=typescript&logoColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite_8-111113?style=for-the-badge&logo=vite&logoColor=646CFF" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-111113?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-111113?style=for-the-badge&logo=cloudflareworkers&logoColor=1D5BFF" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Playwright-111113?style=for-the-badge&logo=playwright&logoColor=2EAD33" alt="Playwright" />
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
  <sub>© 2026 Bobby Fajar Christian · <a href="https://sirna.limaraya.com/">sirna.limaraya.com</a> · <a href="https://github.com/bobbyfch/sirna">GitHub (Open Source)</a> · <a href="https://limaraya.com/">limaraya.com</a></sub>
</div>
