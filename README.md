<div align="center">
  <img src="public/assets/logo.svg" alt="Sirna" width="72" />
  <h1>Sirna</h1>
  <p><strong>Cek dulu apa yang file-mu bocorkan, sebelum kamu kirim ke orang.</strong></p>
  <p>
    <a href="https://sirna.limaraya.com/?lang=en">Buka Sirna ↗</a>
    · <a href="docs/privacy-assurance.md">Batas privasi</a>
    · <a href="SECURITY.md">Lapor keamanan</a>
  </p>
  <p>
    <a href="https://github.com/bobbyfch/sirna/actions/workflows/ui-qa.yml"><img src="https://github.com/bobbyfch/sirna/actions/workflows/ui-qa.yml/badge.svg?branch=main" alt="Status workflow UI QA" /></a>
    <a href="LICENSE"><img src="docs/readme/badge-license.svg" alt="Lisensi AGPL-3.0" /></a>
  </p>
</div>

<p align="center">
  <a href="https://sirna.limaraya.com/?lang=en"><img src="docs/readme/sirna-home.png" alt="Halaman utama Sirna di desktop: alur tiga langkah, impor file, empat alat cepat" width="960" /></a>
</p>

Sirna memeriksa dan membersihkan gambar, dokumen, audio, teks, tautan, dan kode QR langsung di browser. Tanpa akun, file tidak diunggah ke server.

## Cara pakai

| 1. Pilih | 2. Periksa | 3. Ekspor |
| --- | --- | --- |
| Buka file, folder, atau contoh bawaan. | Lihat temuan, pilih yang mau dibersihkan atau disensor. | Simpan hasilnya, lalu periksa lagi sebelum dibagikan. |

## Yang bisa dilakukan

- **Periksa file:** metadata dan GPS gambar, metadata dan script PDF, properti Office, tag audio, URL, dan tujuan QR.
- **Sensor isi sensitif:** preset yang bisa diedit untuk dokumen Indonesia yang umum. OCR dan deteksi QR lokal bisa menyarankan area yang perlu ditutup.
- **Bersihkan dan ekspor:** hapus metadata yang dikenali, kompres file, ganti nama file, susun atau tandatangani PDF, samarkan teks dengan alias lokal yang bisa dibalik.
- **Verifikasi hasil:** buka lagi hasil ekspor dan periksa piksel atau field yang penting. Blok solid lebih aman untuk sensor gambar daripada blur, pikselasi, atau emoji.

## Privasi, dengan batas yang jelas

File diproses di browser. Aplikasi dan modelnya bisa meminta aset same-origin sampai ter-cache; riwayat file lokal bersifat opt-in. Temuan hanya mencakup pola dan format yang dikenali, jadi Sirna tidak menjanjikan anonimitas, penghapusan jejak asal-usul AI, deteksi malware, atau bahwa sebuah file aman dibagikan.

Detail cakupan format, penyimpanan, dan jaringan ada di [privacy assurance](docs/privacy-assurance.md).

## Status

Live di [sirna.limaraya.com](https://sirna.limaraya.com/). QA perangkat fisik (POCO F6) masih jadi prioritas; jangan anggap semua format teruji di semua perangkat.

## Jalanin lokal

Butuh Node.js 24–26 dan npm.

```sh
npm ci
npm run dev
```

Cek rilis: `npm run verify` dan `npm run test:responsive`. Baca [kontrak UI](docs/quiet-privacy-ui.md) sebelum mengubah workbench atau alur ekspor.

## Struktur

- `src/` — aplikasi (React, TypeScript, Vite, Tailwind CSS, Base UI, Motion, Lucide)
- `public/` — aset statis dan logo
- `docs/` — privasi, kontrak UI, catatan proyek
- `tests/` — pengujian
- `wrangler.jsonc` — deploy Cloudflare Workers

## Catatan proyek

- [Privacy assurance dan cek rilis](docs/privacy-assurance.md)
- [Kontrak UI dan interaksi](docs/quiet-privacy-ui.md)
- [Kebijakan keamanan](SECURITY.md)
- [Kebijakan brand](TRADEMARKS.md)
- [Lisensi](LICENSE) · AGPL-3.0
