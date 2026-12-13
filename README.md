<div align="center">
<img src="public/assets/logo.svg" alt="Sirna" width="84" />
<h1>Sirna</h1>
<p><a href="https://sirna.limaraya.com/">Buka Sirna</a> · <a href="SECURITY.md">Security</a> · <a href="docs/privacy-assurance.md">Privacy assurance</a></p>
</div>

[![License AGPL-3.0](docs/readme/badge-license.svg)](LICENSE)

Sirna helps you check what a file reveals before you share it. Processing is designed to happen on your device. App and model assets may need a network connection; offline use requires cached assets. No account is required, and local result history is opt-in.

[Protection limits](#what-sirna-does-not-guarantee) · [Development](#development)

[![Sirna showing a fictional document with sensitive fields masked](https://raw.githubusercontent.com/bobbyfch/bobbyfch/91e48c36f30dfb9203c2db7bce850c48c85b862d/assets/side-a-sirna.webp)](https://sirna.limaraya.com/?lang=en)

*Redaction example using a fictional document, captured in December 2026.*

## What you can do

- **Files and photos:** inspect and clean recognized metadata (including EXIF and GPS), compress files, or replace filenames.
- **Indonesian documents:** use editable presets for e-KTP, bank cards, transfers, shipping labels, and chats. Local OCR and QR detection suggest areas to mask.
- **Documents and audio:** review metadata and scripts in PDFs, organize and sign PDFs, review Office metadata and audio tags.
- **Prompts and logs:** mask known text patterns or use reversible local aliases. Review the text before sending it elsewhere.
- **Links and QR codes:** inspect destinations and remove known tracking parameters; URL checks use offline heuristics.

For sensitive text in an image, use solid blocks and reopen the exported file to check the coverage. Blur, pixelation, and emoji are not secure redaction.

## What Sirna does not guarantee

- No promise of anonymity, zero traces, AI provenance removal, malware detection, biometric resistance or safety to share.
- Inspection is bounded and format-dependent; the report lists recognized findings, not a probability of safety. C2PA signatures are not cryptographically validated by the metadata heuristic.
- A hash identifies bytes; it does not establish safety or provenance. Local reports are self-generated, not third-party certificates.
- The resource activity view is not a network audit. Same-origin asset requests are normal.
- Clearing the session releases app references and attempts to remove opted-in history. It is not physical-memory erasure and does not delete downloaded copies or the system clipboard.
- Text masking is pseudonymization; names, addresses, context and unknown secret patterns may be missed.

## Development

React 19, TypeScript, Vite 8, Tailwind 4, and Motion. Use Node.js 24–26 and npm. Processing uses browser-side Tesseract, ONNX Runtime Web, MediaPipe, jsQR, pdf-lib, heic-to and JSZip; retain on-device handling, lazy model loading and bounded memory. Exact versions are in the lockfile; a newer library is not a migration requirement.

```sh
npm ci
npm run dev
```

Before submitting a change:

```sh
npm run verify
npx playwright install chromium
npm run test:responsive
npm run test:metadata-oracle
```

See [privacy assurance and validation gates](docs/privacy-assurance.md), [UI design](docs/quiet-privacy-ui.md), [security reporting](SECURITY.md), and [responsive UI CI](.github/workflows/ui-qa.yml). The code is licensed under AGPL-3.0; brand rights are described in [TRADEMARKS.md](TRADEMARKS.md).
