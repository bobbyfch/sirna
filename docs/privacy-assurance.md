# Privacy assurance

Sirna processes files in the browser. This page describes the boundary of that protection, what the app checks, and how to test changes.

## What stays local

Files, visible personal data, metadata and alias mappings remain within the browser processing flow. Local history is opt-in. The app or its models may make same-origin asset requests until cached. The in-app resource view is not a network audit.

Trust spans the browser and file parsers, ML workers, storage, clipboard, service worker/cache, static origin and the OS mechanisms used to share exports. A compromised device, browser, extension, origin or dependency is outside this boundary.

## What findings mean

- **Metadata:** Bounded, format-specific parsers identify recognized fields. Unrecognized data and watermarks can remain. C2PA signatures are not cryptographically validated by heuristic findings.
- **Image redaction:** OCR and editable region suggestions can miss sensitive content. Use solid blocks and review the exported pixels, not just the preview.
- **Text masking:** Regex and custom-term aliases are reversible pseudonymization. Names, addresses, context and unknown secret patterns can be missed; no contextual ML model is used here.
- **Session clear:** An epoch guard limits stale import/clean results; clearing waits for pending history before removing references. It does not physically wipe RAM or clear system clipboard or downloaded copies. Other in-flight paths still need stress testing.
- **Reports:** Findings, inspection limits and a SHA-256 prefix are locally generated, not independently signed or attested. A hash identifies bytes; it does not establish safety or provenance.

## Release checks

### Automated tests

```sh
npm run verify
npx playwright install chromium
npm run test:responsive
npm run test:metadata-oracle
```

- **Responsive browser run:** see the [UI contract](quiet-privacy-ui.md#verification) for supported widths and themes. The route guard rejects external and non-GET/HEAD requests for tested journeys. This test blocks service workers; separately test active workers and offline cache.
- **Metadata oracle:** needs ExifTool on PATH. It processes a synthetic GPS/EXIF JPEG through the actual browser export, then checks the output independently with ExifTool. Extend oracle coverage to PNG/XMP, Office and PDF fixtures; compare using ExifTool (`exiftool -a -G1 -s input output`) and independent PDF/ZIP tools. Record per-format misses, decode integrity, resolution and byte size. Never use real personal data.

### Manual and device checks

- **Network and races:** inspect same-origin and cross-origin requests with DevTools/Playwright and a proxy. Exercise lazy model loading, offline paths, failed requests and overlapping operations. File/text payloads must not leave the app during processing.
- **Redaction:** on synthetic documents, inspect exported pixels, OCR, thumbnails and metadata. Measure misses by layout; do not promise complete automatic KTP coverage.
- **Core task:** a user can import, understand findings, redact, review and export without choosing advanced settings. Validate synthetic KTP, transfer, document and AI prompt tasks. Report measured completion and failures.

### Candidate features, not release claims

- **Indonesian PII benchmark:** use synthetic names, addresses, NIK, phone numbers, emails and tokens in mixed ID/EN. Measure precision/recall by class, latency, peak memory and model size on low-end Android and desktop. An optional pinned [local Privacy Filter model](https://github.com/openai/privacy-filter) requires verified license, tokenizer, assets and mobile results; no automatic download or cloud fallback.
- **Share target:** evaluate [PWA POST interception](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target). Fail closed without forwarding shared bytes to the hosting origin; handle worker lifecycle and avoid persistent storage by default. Keep disabled until verified on real Android.

These checks do not establish complete format coverage, a measured zero-byte claim, an independent audit or security certification. See [security reporting](../SECURITY.md).
