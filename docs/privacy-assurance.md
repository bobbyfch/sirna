# Privacy assurance and release gates

## Threat model
Assets: source files, metadata, visible PII, text aliases, local history, exports. Trust boundaries: file parser/ML workers, browser storage and clipboard, service worker/cache, same-origin static hosting, OS share destinations, external agents. A compromised browser, origin, dependency or OS is outside the protection boundary.

| Property | Current mechanism | Evidence / limitation |
| --- | --- | --- |
| Local processing | Browser engines; same-origin dependencies and CSP | No claim of measured zero bytes; network regression added, not an independent audit |
| Metadata | Format-specific parsers and bounded output inspection | Header limits, unrecognized fields and signal watermarks; C2PA signature not validated |
| Visual PII | Default solid blocks, editable region suggestions | Review coverage and exported pixels; OCR false negatives possible |
| Text | Regex/custom term aliases | Reversible pseudonymization; no contextual ML model |
| Session | Epoch guard for import/cleaning, wait pending history before clear | No physical RAM wipe; in-flight operations elsewhere still require stress tests; downloads/clipboard unaffected |
| Report | Remaining recognized findings, limited-state flag, SHA-256 prefix | Self-generated, no signature or attestation; never a guarantee |

## Release gates (not yet measured)
1. Run npm run verify and npm run test:responsive with Chromium; include both themes, 320–1920 px. Regression route guard rejects external and non-GET/HEAD requests for tested journeys; service workers blocked in this test, so repeat with active workers and offline cache separately.
2. Independent format oracle: `npm run test:metadata-oracle` creates a synthetic JPEG with GPS and identifying EXIF, imports and exports via the actual browser app, then independently checks the output with ExifTool (requires installed ExifTool and Playwright Chromium). Extend to PNG/XMP and Office/PDF samples, compare using ExifTool `exiftool -a -G1 -s input output` and independent PDF/ZIP tools. Record per-format false negatives, decode integrity, resolution and byte size. No real PII.
3. Verify network with browser DevTools/Playwright and an intercepting proxy, same-origin and cross-origin; test lazy model load, offline, failed requests and session races. No file/text payload may leave the app during the processing workflow.
4. Redaction fixtures: solid masks must fully cover synthetic values; inspect exported pixels, OCR output, thumbnails and metadata. Measure misses by document layout. Do not promise complete automatic KTP coverage.
5. Indonesian PII benchmark: synthetic names, addresses, NIK, phone, email, tokens, mixed ID/EN. Record precision/recall by class, latency, peak memory and model size on low-end Android and desktop. Evaluate OpenAI Privacy Filter (https://github.com/openai/privacy-filter) as an optional pinned local model; no automatic download or cloud fallback. Do not ship before license, tokenizer, model assets and mobile results are verified.
6. Share target: evaluate installed-PWA POST interception (https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target). Must fail closed without forwarding shared bytes to the hosting origin, handle worker lifecycle and avoid persistent storage by default. Not enabled until verified on real Android.
7. Product acceptance: users can import, understand findings, redact, review and export without selecting advanced engine settings. Validate on synthetic KTP, transfer, document and AI prompt workflows. Publish measured completion rates and failure cases.

No completed benchmarks, external audit or independent certification are asserted by this document.
