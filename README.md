<div align="center">
  <img src="public/assets/logo.svg" alt="Sirna" width="72" />
  <h1>Sirna</h1>
  <p><strong>Know what your files reveal before you share them.</strong></p>
  <p>
    <a href="https://sirna.limaraya.com/?lang=en">Open Sirna ↗</a>
    · <a href="docs/privacy-assurance.md">Privacy boundaries</a>
    · <a href="SECURITY.md">Security reporting</a>
  </p>
  <p>
    <a href="https://github.com/bobbyfch/sirna/actions/workflows/ui-qa.yml"><img src="https://github.com/bobbyfch/sirna/actions/workflows/ui-qa.yml/badge.svg?branch=main" alt="UI QA workflow status" /></a>
    <a href="LICENSE"><img src="docs/readme/badge-license.svg" alt="AGPL-3.0 license" /></a>
  </p>
</div>

<p align="center">
  <a href="https://sirna.limaraya.com/?lang=en"><img src="docs/readme/sirna-home.png" alt="Sirna desktop home with a three-step workflow, file import and four icon-led quick tools" width="960" /></a>
</p>

<p align="center"><sub>Choose a file, review what it reveals, then export a cleaner copy.</sub></p>

Sirna helps you inspect and clean images, documents, audio, text, links and QR codes in your browser. No account is required.

## 🧭 A simple workflow

| 📂 Choose | 👁️ Review | ⬇️ Export |
| --- | --- | --- |
| Open a file, folder or sample. | Inspect findings and choose what to clean or redact. | Save the result, then check it before sharing. |

## ✨ What you can do

- **Inspect files:** review image metadata and GPS, PDF metadata and scripts, Office properties, audio tags, URLs and QR destinations.
- **Redact sensitive content:** use editable presets for common Indonesian documents. Local OCR and QR detection can suggest areas to cover.
- **Clean and export:** remove recognized metadata, compress files, replace filenames, organize or sign PDFs, and mask text with reversible local aliases.
- **Verify the result:** reopen exports and inspect the pixels or fields that matter. Solid blocks are safer for image redaction than blur, pixelation or emoji.

## 🔐 Privacy, with clear limits

Files are processed in the browser. The app and its models may request same-origin assets until they are cached; local file history is opt-in. Findings cover recognized patterns and formats, so Sirna does not promise anonymity, AI provenance removal, malware detection or that a file is safe to share.

See [privacy assurance](docs/privacy-assurance.md) for format coverage, storage and network details.

## 🧰 Built with

React · TypeScript · Vite · Tailwind CSS · Base UI · Motion · Lucide · Cloudflare Workers

## 🚀 Run the app

Requires Node.js 24–26 and npm.

```sh
npm ci
npm run dev
```

For the release checks, run `npm run verify` and `npm run test:responsive`. See the [UI contract](docs/quiet-privacy-ui.md) before changing the workbench or export flow.

## 📚 Project notes

- [Privacy assurance and release checks](docs/privacy-assurance.md)
- [UI and interaction contract](docs/quiet-privacy-ui.md)
- [Security policy](SECURITY.md)
- [Brand policy](TRADEMARKS.md)
- [License](LICENSE) · AGPL-3.0
