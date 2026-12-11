<div align="center">
<img src="public/assets/logo.svg" alt="Sirna" width="84" />
<h1>Sirna</h1>
<p><strong>Privasi, lebih sederhana. · Privacy, made simple.</strong></p>
<p><a href="https://sirna.limaraya.com/">Buka Sirna</a> · <a href="SECURITY.md">Security</a> · <a href="docs/privacy-assurance.md">Privacy assurance</a> · <a href="LICENSE">AGPL-3.0</a></p>
</div>

**Inspect a file before you share it.** Sirna helps review recognized metadata, mask sensitive content, compress files and inspect links or QR codes. Processing is designed to happen on-device; app and model assets may require a network connection. No account is required. Local result history is opt-in.

[Protection limits](#what-sirna-does-not-guarantee) · [Development](#development)

## Inspect · Protect · Review

| Task | What Sirna offers |
| --- | --- |
| Files and photos | Recognized EXIF/GPS/metadata inspection and cleaning, file compression, optional filename replacement |
| Indonesian documents | Editable e-KTP, bank card, transfer, shipping label and chat presets; local OCR and QR region suggestions; solid masking default |
| Documents and audio | PDF metadata/script handling, PDF organization and signing, Office metadata and audio tags |
| AI prompts and logs | Pattern-based masking and reversible local aliases; manual review before sending to another service |
| Links | Known tracking parameter cleanup and offline URL heuristics |

Select files, inspect the result, apply protection as appropriate, then review the exported output. For sensitive text in images, use solid blocks, verify coverage and reopen the output. Blur, pixelation and emoji are visual effects, not secure redaction.

## What Sirna does not guarantee

- No promise of anonymity, zero traces, AI provenance removal, malware detection, biometric resistance or safety to share.
- Inspection is bounded and format-dependent; the report lists recognized findings, not a probability of safety. C2PA signatures are not cryptographically validated by the metadata heuristic.
- A hash identifies bytes; it does not establish safety or provenance. Local reports are self-generated, not third-party certificates.
- Resource activity is not a network audit. Same-origin asset requests are normal; offline operation requires cached assets.
- Clearing the session releases app references and attempts to remove opted-in history. It is not physical-memory erasure and does not delete downloaded copies or the system clipboard.
- Text masking is pseudonymization; names, addresses, context and unknown secret patterns may be missed.

## Development

React, TypeScript, Vite and browser-based processing engines. Use Node.js 24–26 (as declared by package.json) and npm.

```sh
npm ci
npm run dev
```

Before submitting a change:

```sh
npm run verify
npx playwright install chromium
npm run test:responsive
```

See [privacy assurance and validation gates](docs/privacy-assurance.md), [UI design](docs/quiet-privacy-ui.md), [security reporting](SECURITY.md), and [responsive UI CI](.github/workflows/ui-qa.yml). The code is licensed under AGPL-3.0; brand rights are described in [TRADEMARKS.md](TRADEMARKS.md). Existing file engines remain format-specific; see the source for technical scope.
