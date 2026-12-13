<div align="center">
<img src="public/assets/logo.svg" alt="" width="84" />
<h1>Sirna</h1>
</div>

**Check what a file reveals before you share it.** Sirna is designed to process files on your device, without an account. The app and model files may need a connection until cached. Local result history is opt-in.

**[Open Sirna](https://sirna.limaraya.com/?lang=en)** · [Privacy limits](#privacy-limits) · [Developer setup](#development)

[![Sirna showing a fictional document with sensitive fields masked](https://raw.githubusercontent.com/bobbyfch/bobbyfch/91e48c36f30dfb9203c2db7bce850c48c85b862d/assets/side-a-sirna.webp)](https://sirna.limaraya.com/?lang=en)

*Redaction of a fictional document.*

## Inspect, edit, review

- **Photos and files:** inspect recognized EXIF and GPS fields, clean metadata, compress files or replace filenames.
- **Indonesian documents:** use editable presets for e-KTP, bank cards, transfers, shipping labels and chats. Local OCR and QR detection can suggest areas to mask.
- **Documents and audio:** inspect PDFs for metadata and scripts; organize and sign PDFs, review Office metadata or inspect audio tags.
- **Prompts and logs:** mask recognized patterns or use reversible local aliases.
- **Links and QR codes:** inspect destinations and remove recognized tracking parameters. URL checks use offline heuristics.

**Redacting sensitive text in an image?** Use solid blocks, then reopen the export and check coverage before sharing. Blur, pixelation and emoji are not secure redaction.

## Privacy limits

Sirna reports recognized findings, not a safety score. It does not guarantee anonymity, zero traces, AI provenance removal, malware detection or safety to share. Clearing a session is not a physical memory wipe and does not delete downloaded copies or the system clipboard.

See [privacy assurance](docs/privacy-assurance.md) for format limits, local storage, network assumptions and release checks. Report vulnerabilities through the [security policy](SECURITY.md).

## Development

Use Node.js 24–26 and npm. The app uses React, TypeScript, Vite, Tailwind and Motion; browser-side parsers and ML engines run the processing.

```sh
npm ci
npm run dev
```

Before merging, use the [verification and browser checks](docs/privacy-assurance.md#release-checks). Read the [UI contract](docs/quiet-privacy-ui.md) before changing the workbench or export flow.

[![License AGPL-3.0](docs/readme/badge-license.svg)](LICENSE) · [Brand policy](TRADEMARKS.md)
