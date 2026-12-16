import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PDFDocument, PDFHexString, PDFName } from 'pdf-lib';
import JSZip from 'jszip';
import { encodePng, chunk } from './fixtures/png-io.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), 'sirna-v2-'));
writeFileSync(join(temporary, 'package.json'), '{"type":"module"}');
symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');

const compile = spawnSync(
  process.execPath,
  [
    join(root, 'node_modules/typescript/bin/tsc'),
    'src/inspection.ts',
    'src/jejak.ts',
    'src/engine/audio.ts',
    'src/engine/redact.ts',
    'src/engine/docscan.ts',
    'src/engine/textclean.ts',
    'src/engine/autodetect.ts',
    'src/engine/viewport.ts',
    'src/engine/pdf.ts',
    'src/engine/office.ts',
    'src/engine/cleaner.ts',
    'src/engine/brands.ts',
    'src/engine/heic.ts',
    'src/engine/media.ts',
    'src/engine/receipt.ts',
    'src/engine/nudenet.ts',
    'src/engine/originGuard.ts',
    'src/engine/webmcp.ts',
    '--ignoreConfig',
    '--module', 'esnext',
    '--moduleResolution', 'bundler',
    '--target', 'es2022',
    '--outDir', temporary,
    '--skipLibCheck',
  ],
  { cwd: root, encoding: 'utf8' },
);
assert.equal(compile.status, 0, 'v2 features compile failed: ' + compile.stdout + compile.stderr);

function fixImports(relPath) {
  const full = join(temporary, relPath);
  const src = readFileSync(full, 'utf8')
    .replaceAll('from "./jejak"', 'from "./jejak.js"')
    .replaceAll('from "./brands"', 'from "./brands.js"')
    .replaceAll('from "./heic"', 'from "./heic.js"')
    .replaceAll('from "./media"', 'from "./media.js"')
    .replaceAll('from "./redact"', 'from "./redact.js"')
    .replaceAll('from "./textclean"', 'from "./textclean.js"')
    .replaceAll('from "./cleaner"', 'from "./cleaner.js"');
  writeFileSync(full, src);
  return pathToFileURL(full).href;
}

const moduleUrls = Object.fromEntries(
  [
    'jejak.js',
    'inspection.js',
    'engine/brands.js',
    'engine/heic.js',
    'engine/media.js',
    'engine/redact.js',
    'engine/cleaner.js',
    'engine/audio.js',
    'engine/docscan.js',
    'engine/textclean.js',
    'engine/autodetect.js',
    'engine/viewport.js',
    'engine/pdf.js',
    'engine/office.js',
    'engine/receipt.js',
    'engine/nudenet.js',
    'engine/originGuard.js',
    'engine/webmcp.js',
  ].map(rel => [rel, fixImports(rel)]),
);

const { inspectFile, parseC2paSummary, computeAiVerdict, shouldSkipImageCleaning } = await import(moduleUrls['inspection.js']);
const { stripMp3Meta, stripWavMeta, stripM4aMeta, stripFlacMeta } = await import(moduleUrls['engine/audio.js']);
const { clampBox, buildRedactTemplate, isPhysicalDocumentTemplate } = await import(moduleUrls['engine/redact.js']);
const { detectDocumentBounds, enhanceDocumentScanPixels } = await import(moduleUrls['engine/docscan.js']);
const {
  cleanInvisibleText,
  redactSensitiveText,
  anonymizeTextForLlm,
  restoreAnonymizedText,
  stripTrackingUrls,
  inspectUrlSafety,
} = await import(moduleUrls['engine/textclean.js']);
const {
  isSensitiveOcrToken,
  isSensitiveOcrLine,
  estimateSensitiveBodyZones,
  estimateBodyZonesFromPose,
  preprocessOcrPixels,
  alignKtpBoxesFromLayout,
  extractSensitiveBoxesFromLayout,
} = await import(moduleUrls['engine/autodetect.js']);
const {
  MIN_ZOOM,
  MAX_ZOOM,
  clampViewportTransform,
  zoomAtPoint,
} = await import(moduleUrls['engine/viewport.js']);
const { cleanPdfBlob, addWatermarkToPdfBlob, mergeFilesToCleanPdf, parsePageRanges, extractPdfPages, rotatePdfPages, signPdfBlob } = await import(moduleUrls['engine/pdf.js']);
const { cleanOfficeBlob } = await import(moduleUrls['engine/office.js']);
const { scanBuffer, detectOriginSummary } = await import(moduleUrls['engine/brands.js']);
const { buildOutputName, buildPrivacyShareText, extForMime } = await import(moduleUrls['engine/media.js']);
const { computeShortSha256, buildReceiptData } = await import(moduleUrls['engine/receipt.js']);
const {
  binarySearchQuality,
  stripPngMeta,
  stripJpegMeta,
  stripWebpMeta,
  cleanSvgText,
  stripMp4Meta,
} = await import(moduleUrls['engine/cleaner.js']);
const { decodeNudeNetOutput } = await import(moduleUrls['engine/nudenet.js']);
const { evaluateOriginTrust } = await import(moduleUrls['engine/originGuard.js']);
const { createWebMcpTools } = await import(moduleUrls['engine/webmcp.js']);

function png(extra = []) {
  const raw = encodePng({ width: 1, height: 1, data: Buffer.from([1, 2, 3, 255]) });
  return Buffer.concat([raw.subarray(0, raw.length - 12), ...extra, raw.subarray(raw.length - 12)]);
}

test('C2PA X-Ray distinguishes AI trainedAlgorithmicMedia vs Camera digitalCapture and extracts actions', async () => {
  const aiPayload = Buffer.from(
    '{"claim_generator":"ChatGPT/OpenAI 4o","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia","actions":[{"action":"c2pa.created"},{"action":"c2pa.converted"}]}',
  );
  const aiPng = png([chunk('caBX', aiPayload)]);
  const aiInfo = await inspectFile(new Blob([aiPng], { type: 'image/png' }), 'ai.png');
  assert.equal(aiInfo.credentials, 'embedded');
  assert.ok(aiInfo.c2paSummary);
  assert.equal(aiInfo.c2paSummary.sourceType, 'ai');
  assert.match(aiInfo.c2paSummary.claimGenerator ?? '', /ChatGPT\/OpenAI/);
  assert.ok(aiInfo.c2paSummary.actions.includes('Dibuat (created)'));
  assert.ok(aiInfo.c2paSummary.actions.includes('Konversi format'));

  const camPayload = Buffer.from(
    '{"claim_generator":"Leica M11-P Firmware 2.1","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture","actions":[{"action":"c2pa.created"},{"action":"c2pa.cropped"}]}',
  );
  const camSummary = parseC2paSummary(new Uint8Array(camPayload));
  assert.ok(camSummary);
  assert.equal(camSummary.sourceType, 'camera');
  assert.match(camSummary.claimGenerator ?? '', /Leica M11-P/);
  assert.ok(camSummary.actions.includes('Dipotong (crop)'));
});

test('PDF metadata cleaner strips Author, Creator, Producer, Title, Dates locally', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([200, 200]);
  doc.setTitle('Rahasia Klien');
  doc.setAuthor('Budi Santoso');
  doc.setCreator('Microsoft Word');
  doc.setProducer('macOS Quartz PDFContext');
  doc.setCreationDate(new Date('2026-05-01T10:00:00Z'));
  doc.setModificationDate(new Date('2026-05-02T12:00:00Z'));
  const rawBytes = await doc.save();

  const res = await cleanPdfBlob(new Blob([rawBytes], { type: 'application/pdf' }));
  assert.equal(res.summary.pageCount, 1);
  assert.ok(res.removedFields.includes('Author'));
  assert.ok(res.removedFields.includes('Creator'));
  assert.ok(res.removedFields.includes('Producer'));

  const reloaded = await PDFDocument.load(await res.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(reloaded.getPageCount(), 1);
  assert.ok(!reloaded.getAuthor());
  assert.ok(!reloaded.getCreator());
  assert.ok(!reloaded.getProducer());
  assert.ok(!reloaded.getTitle());
});

test('Audio cleaner losslessly strips MP3 ID3v2+ID3v1, WAV LIST/C2PA, and M4A uuid/udta with stco shift', () => {
  /* 1. MP3 with ID3v2 header (10 + 16B) + audio payload + ID3v1 footer (128B) */
  const id3v2 = Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0, 0, 0, 0, 16]), Buffer.alloc(16, 0x41)]);
  const frames = Buffer.from([0xff, 0xfb, 0x90, 0x00, 1, 2, 3, 4]);
  const id3v1 = Buffer.concat([Buffer.from('TAG'), Buffer.alloc(125, 0x42)]);
  const mp3Clean = stripMp3Meta(new Uint8Array(Buffer.concat([id3v2, frames, id3v1])));
  assert.deepEqual(Buffer.from(mp3Clean.out), frames);
  assert.deepEqual(mp3Clean.removed.sort(), ['ID3v1', 'ID3v2']);

  /* 2. WAV with fmt, LIST, C2PA, and data */
  function wavChunk(id, payload) {
    const hdr = Buffer.alloc(8);
    hdr.write(id, 0, 4, 'ascii');
    hdr.writeUInt32LE(payload.length, 4);
    const pad = payload.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
    return Buffer.concat([hdr, payload, pad]);
  }
  const fmtC = wavChunk('fmt ', Buffer.alloc(16, 1));
  const listC = wavChunk('LIST', Buffer.from('INFOIART\x04\x00\x00\x00Test'));
  const c2paC = wavChunk('C2PA', Buffer.from('c2pa-manifest'));
  const dataC = wavChunk('data', Buffer.from([9, 8, 7, 6]));
  const body = Buffer.concat([Buffer.from('WAVE'), fmtC, listC, c2paC, dataC]);
  const riffHdr = Buffer.alloc(8);
  riffHdr.write('RIFF', 0, 4, 'ascii');
  riffHdr.writeUInt32LE(body.length, 4);
  const wavClean = stripWavMeta(new Uint8Array(Buffer.concat([riffHdr, body])));
  assert.ok(wavClean.removed.includes('RIFF LIST/INFO'));
  assert.ok(wavClean.removed.includes('C2PA'));
  assert.equal(wavClean.out.length, 12 + fmtC.length + dataC.length);

  /* 3. M4A with ftyp + uuid + moov(udta + trak/stco) + mdat */
  function atom(type, payload) {
    const hdr = Buffer.alloc(8);
    hdr.writeUInt32BE(8 + payload.length, 0);
    hdr.write(type, 4, 4, 'ascii');
    return Buffer.concat([hdr, payload]);
  }
  const ftyp = atom('ftyp', Buffer.from('M4A \x00\x00\x00\x00M4A isom'));
  const uuid = atom('uuid', Buffer.alloc(20, 0x55));
  const udta = atom('udta', Buffer.from('secret-author'));
  const stcoPayload = Buffer.alloc(12);
  stcoPayload.writeUInt32BE(0, 0); // version/flags
  stcoPayload.writeUInt32BE(1, 4); // count=1
  const origMdatOffset = ftyp.length + uuid.length + (8 + udta.length + (8 + 8 + 12));
  stcoPayload.writeUInt32BE(origMdatOffset + 8, 8);
  const stco = atom('stco', stcoPayload);
  const trak = atom('trak', stco);
  const moov = atom('moov', Buffer.concat([udta, trak]));
  const mdat = atom('mdat', Buffer.from([1, 2, 3, 4]));
  const m4aClean = stripM4aMeta(new Uint8Array(Buffer.concat([ftyp, uuid, moov, mdat])));
  assert.ok(m4aClean.removed.includes('C2PA/UUID'));
  assert.ok(m4aClean.removed.includes('Atom udta'));
  const expectedShift = uuid.length + udta.length;
  const stcoIdx = Buffer.from(m4aClean.out).indexOf('stco');
  assert.ok(stcoIdx > 0);
  const patchedOffset = Buffer.from(m4aClean.out).readUInt32BE(stcoIdx + 12);
  assert.equal(patchedOffset, origMdatOffset + 8 - expectedShift);
});

test('Office DOCX cleaner removes Author, LastModifiedBy, Company via JSZip', async () => {
  const zip = new JSZip();
  zip.file(
    'docProps/core.xml',
    '<?xml version="1.0"?><cp:coreProperties><dc:creator>Alice</dc:creator><cp:lastModifiedBy>Bob</cp:lastModifiedBy></cp:coreProperties>',
  );
  zip.file('docProps/app.xml', '<?xml version="1.0"?><Properties><Company>Acme Corp</Company></Properties>');
  zip.file('word/document.xml', '<w:document>Halo</w:document>');
  const buf = await zip.generateAsync({ type: 'uint8array' });

  const res = await cleanOfficeBlob(new Blob([buf]), 'kontrak.docx');
  assert.ok(res.removedFields.includes('Author'));
  assert.ok(res.removedFields.includes('Editor terakhir'));
  assert.ok(res.removedFields.includes('Perusahaan'));

  const outZip = await JSZip.loadAsync(await res.blob.arrayBuffer());
  const coreAfter = await outZip.file('docProps/core.xml').async('string');
  const appAfter = await outZip.file('docProps/app.xml').async('string');
  assert.doesNotMatch(coreAfter, /Alice|Bob/);
  assert.doesNotMatch(appAfter, /Acme Corp/);
});

test('Smart Compress binary search finds highest quality under target byte budget', async () => {
  /* Simulated encoder: size = quality * 10 KB */
  const res = await binarySearchQuality(
    async q => ({ size: q * 10 * 1024 }),
    500 * 1024,
    95,
    28,
  );
  assert.equal(res.hitTarget, true);
  assert.equal(res.quality, 50);
  assert.equal(res.best.size, 500 * 1024);
});

test('Visual redaction clampBox normalizes reverse drag and rejects tiny accidental clicks', () => {
  assert.equal(clampBox({ x: 0.5, y: 0.5, w: 0.002, h: 0.002 }), null);
  const norm = clampBox({ x: 0.6, y: 0.7, w: -0.2, h: -0.3 });
  assert.ok(norm);
  assert.ok(Math.abs(norm.x - 0.4) < 1e-6);
  assert.ok(Math.abs(norm.y - 0.4) < 1e-6);
  assert.ok(Math.abs(norm.w - 0.2) < 1e-6);
  assert.ok(Math.abs(norm.h - 0.3) < 1e-6);
});

test('Invisible Unicode text cleaner strips zero-width, tag block, and normalizes narrow NBSP', () => {
  const dirty = 'Halo\u200B dunia\u202F2026\u200D\u{E0061}!';
  const res = cleanInvisibleText(dirty);
  assert.equal(res.cleaned, 'Halo dunia 2026!');
  assert.equal(res.removedCount, 3);
  assert.equal(res.normalizedSpaces, 1);
  assert.ok(res.findings.some(f => f.codePoint === 'U+200B'));
});

test('AI verdict accurately separates clean, authentic camera C2PA, and AI, and skips clean image processing', async () => {
  /* 1. Clean PNG -> verdict clean -> skip cleaning by default */
  const cleanBytes = png();
  const cleanScan = scanBuffer(cleanBytes, 'image');
  const cleanInsp = await inspectFile(new Blob([cleanBytes], { type: 'image/png' }), 'clean.png');
  assert.equal(cleanScan.hasAI, false);
  assert.equal(computeAiVerdict(cleanScan, cleanInsp), 'clean');
  assert.equal(shouldSkipImageCleaning('clean', false, { profile: 'label', format: 'same', targetSizeKB: 0 }), true);
  /* Does NOT skip if user explicitly requests format conversion, Smart Compress, Deep, or HEIC */
  assert.equal(shouldSkipImageCleaning('clean', false, { profile: 'label', format: 'image/webp', targetSizeKB: 0 }), false);
  assert.equal(shouldSkipImageCleaning('clean', false, { profile: 'label', format: 'same', targetSizeKB: 500 }), false);
  assert.equal(shouldSkipImageCleaning('clean', false, { profile: 'deep', format: 'same', targetSizeKB: 0 }), false);
  assert.equal(shouldSkipImageCleaning('clean', true, { profile: 'label', format: 'same', targetSizeKB: 0 }), false);

  /* 2. Authentic camera PNG with C2PA digitalCapture -> camera-c2pa (NOT AI!) */
  const camPayload = Buffer.from(
    '{"claim_generator":"Leica M11-P","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture","actions":[{"action":"c2pa.created"}]}',
  );
  const camBytes = png([chunk('caBX', camPayload)]);
  const camScan = scanBuffer(camBytes, 'image');
  const camInsp = await inspectFile(new Blob([camBytes], { type: 'image/png' }), 'leica.png');
  assert.equal(camScan.hasAI, false);
  assert.equal(computeAiVerdict(camScan, camInsp), 'camera-c2pa');
  assert.equal(shouldSkipImageCleaning('camera-c2pa', false, { profile: 'label', format: 'same', targetSizeKB: 0 }), false);
});

test('Social share summary is anonymous, informative, and includes sirna.limaraya.com', () => {
  const txt = buildPrivacyShareText({
    removedCount: 4,
    scoreBefore: 40,
    scoreAfter: 100,
    bytesSaved: 51200,
    isAi: true,
  });
  assert.match(txt, /4 temuan berkurang/);
  assert.doesNotMatch(txt, /40 → 100/);
  assert.match(txt, /https:\/\/sirna\.limaraya\.com\//);
  assert.match(txt, /bukan jaminan keamanan/);
});

test('Auto PII text redactor masks Indonesian NIK, phone, email, and API tokens locally', () => {
  const raw = 'NIK 3171051203900001 HP 0812-3456-7890 email budi@contoh.id key sk-proj_1234567890abcdef1234';
  const res = redactSensitiveText(raw);
  assert.equal(res.totalMasked, 4);
  assert.match(res.redacted, /\[NIK-DISENSOR\]/);
  assert.match(res.redacted, /\[HP-DISENSOR\]/);
  assert.match(res.redacted, /\[EMAIL-DISENSOR\]/);
  assert.match(res.redacted, /\[TOKEN-DISENSOR\]/);
  assert.doesNotMatch(res.redacted, /3171051203900001|0812-3456-7890|budi@contoh\.id/);
});

test('OCR PII matchers accurately flag NIK, phone, email, and Indonesian license plates', () => {
  assert.equal(isSensitiveOcrToken('3171051203900001'), true);
  assert.equal(isSensitiveOcrToken('081234567890'), true);
  assert.equal(isSensitiveOcrToken('budi@contoh.id'), true);
  assert.equal(isSensitiveOcrToken('Halo'), false);
  assert.equal(isSensitiveOcrLine('Plat B 1234 ABC'), true);
  assert.equal(isSensitiveOcrLine('Selamat pagi'), false);
});

test('Indonesian redaction templates produce valid normalized tunable boxes for e-KTP, Bank Card, and Resi', () => {
  const ktp = buildRedactTemplate('ktp', 'blur', '🙈', 0.8);
  assert.equal(ktp.length, 4);
  assert.ok(ktp.some(b => b.label === 'NIK'));
  assert.ok(ktp.some(b => b.label === 'Nama & TTL'));
  assert.ok(ktp.some(b => b.label === 'Alamat'));
  assert.ok(ktp.some(b => b.label === 'Tanda Tangan'));
  for (const b of ktp) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1 && b.y + b.h <= 1);
  }
  assert.equal(buildRedactTemplate('card', 'solid').length, 2);
  assert.equal(buildRedactTemplate('resi', 'pixelate').length, 2);
});

test('detectDocumentBounds accurately finds crop bounds and tilt angle of a rotated cyan e-KTP card', () => {
  const W = 200;
  const H = 140;
  const rgba = new Uint8ClampedArray(W * H * 4);
  /* Fill white background */
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 248;
    rgba[i + 1] = 248;
    rgba[i + 2] = 248;
    rgba[i + 3] = 255;
  }
  /* Draw a cyan card (120x76) rotated +9 deg centered at (100, 70) */
  const angleRad = (9 * Math.PI) / 180;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - 100;
      const dy = y - 70;
      const rx = dx * cos + dy * sin;
      const ry = -dx * sin + dy * cos;
      if (Math.abs(rx) <= 60 && Math.abs(ry) <= 38) {
        const idx = (y * W + x) * 4;
        rgba[idx] = 110;
        rgba[idx + 1] = 200;
        rgba[idx + 2] = 235;
      }
    }
  }
  const res = detectDocumentBounds(rgba, W, H);
  assert.equal(res.found, true);
  assert.equal(res.shouldCrop, true);
  assert.equal(res.shouldStraighten, true);
  assert.ok(Math.abs(res.angleDeg - 9) <= 1.2, `Expected ~9 deg, got ${res.angleDeg}`);
  assert.ok(Math.abs(res.boxW - 120 / W) <= 0.06, `Unexpected boxW ${res.boxW}`);
  assert.ok(Math.abs(res.boxH - 76 / H) <= 0.06, `Unexpected boxH ${res.boxH}`);
});

test('stripTrackingUrls removes IG/YT/Shopee/X trackers while preserving essential query params', () => {
  const input =
    'Lihat https://www.instagram.com/p/abc/?igsh=xyz&utm_source=ig_web dan https://www.youtube.com/watch?v=abc123&si=track99 serta https://x.com/sirna/status/1?s=20&t=tok';
  const res = stripTrackingUrls(input);
  assert.equal(res.urlsCleaned, 3);
  assert.equal(res.paramsRemoved, 5);
  assert.doesNotMatch(res.cleaned, /igsh|utm_source|si=track99|[?&]s=20|[?&]t=tok/);
  assert.match(res.cleaned, /watch\?v=abc123/);
});

test('Screenshot templates (transfer, chat) skip physical auto-crop and produce valid boxes', () => {
  assert.equal(isPhysicalDocumentTemplate('ktp'), true);
  assert.equal(isPhysicalDocumentTemplate('transfer'), false);
  assert.equal(isPhysicalDocumentTemplate('chat'), false);
  assert.equal(buildRedactTemplate('transfer', 'blur').length, 3);
  assert.equal(buildRedactTemplate('chat', 'blur').length, 1);
});

test('Local PDF merge and verification watermarking produce clean zero-metadata PDFs', async () => {
  const d1 = await PDFDocument.create();
  d1.addPage([400, 300]);
  d1.setAuthor('Rahasia 1');
  const b1 = new Blob([await d1.save()], { type: 'application/pdf' });

  const d2 = await PDFDocument.create();
  d2.addPage([400, 300]);
  d2.setAuthor('Rahasia 2');
  const b2 = new Blob([await d2.save()], { type: 'application/pdf' });

  const merged = await mergeFilesToCleanPdf([
    { blob: b1, kind: 'pdf' },
    { blob: b2, kind: 'pdf' },
  ]);
  assert.equal(merged.pageCount, 2);
  const reloaded = await PDFDocument.load(await merged.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(reloaded.getPageCount(), 2);
  assert.equal(reloaded.getAuthor(), undefined);

  const wmed = await addWatermarkToPdfBlob(merged.blob, 'HANYA UNTUK LAMARAN KERJA · 01 DES 2026', 0.25);
  assert.equal(wmed.pageCount, 2);
  const reloadedWm = await PDFDocument.load(await wmed.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(reloadedWm.getPageCount(), 2);
  assert.equal(reloadedWm.getAuthor(), undefined);
});

test('Local PDF split/extract, rotate 90deg, and transparent PNG e-sign produce valid zero-metadata PDFs', async () => {
  assert.deepEqual(parsePageRanges('1-2, 4', 5), [0, 1, 3]);
  assert.throws(() => parsePageRanges('1-9', 4));

  const src = await PDFDocument.create();
  src.addPage([400, 600]);
  src.addPage([400, 600]);
  src.addPage([400, 600]);
  src.setAuthor('Rahasia');
  const srcBlob = new Blob([await src.save()], { type: 'application/pdf' });

  const split = await extractPdfPages(srcBlob, '1, 3');
  assert.equal(split.pageCount, 2);
  const splitDoc = await PDFDocument.load(await split.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(splitDoc.getPageCount(), 2);
  assert.equal(splitDoc.getAuthor(), undefined);

  const rot = await rotatePdfPages(split.blob, 90);
  const rotDoc = await PDFDocument.load(await rot.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(rotDoc.getPages()[0].getRotation().angle, 90);

  const sigPng = new Blob([png()], { type: 'image/png' });
  const signed = await signPdfBlob(rot.blob, sigPng, { pageTarget: 'last', corner: 'bottom-right' });
  assert.equal(signed.signedPage, 2);
  const signedDoc = await PDFDocument.load(await signed.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(signedDoc.getPageCount(), 2);
  assert.equal(signedDoc.getAuthor(), undefined);
});

test('Origin summary humanizes Seedream/OpenAI with logos, clean model hint, and filters binary CBOR noise from Prompt AI', () => {
  const seedreamCbor = new TextEncoder().encode(
    'c2pa\x00softwareAgent\uFFFDdnameqBytePlus_ModelArkgversione1.0.0jparameters\x00seedream-5-0-proflog_idxATMABungwSDMmt2dBx8AAAA',
  );
  const scanSeedream = scanBuffer(seedreamCbor, 'image');
  assert.ok(scanSeedream.found.includes('Seedream / ByteDance'));
  assert.equal(scanSeedream.modelHint, 'seedream-5-0-pro');
  assert.equal(scanSeedream.interesting.length, 0, 'Binary CBOR noise must not leak into Prompt AI');

  const originSeedream = detectOriginSummary(scanSeedream, null, [...scanSeedream.found, 'IPTC']);
  assert.ok(originSeedream);
  assert.equal(originSeedream.headline, 'Dibuat dengan Seedream');
  assert.equal(originSeedream.logo.svgId, 'seedream');
  assert.ok(originSeedream.subtitle?.includes('ByteDance'));
  assert.ok(originSeedream.subtitle?.includes('seedream-5-0-pro'));
  assert.ok(!originSeedream.techTraces.includes('Seedream / ByteDance'));

  const openaiBuf = new TextEncoder().encode('c2pa claim_generator ChatGPT / OpenAI gpt-image-1');
  const scanOpenAi = scanBuffer(openaiBuf, 'image');
  const originOpenAi = detectOriginSummary(scanOpenAi, null, scanOpenAi.found);
  assert.ok(originOpenAi);
  assert.equal(originOpenAi.headline, 'Dibuat dengan OpenAI');
  assert.equal(originOpenAi.logo.file, 'openai.png');
  assert.ok(originOpenAi.subtitle?.includes('gpt-image-1'));
});

test('Anonymous Privacy Receipt computes real SHA-256 fingerprint and formats zero-PII bilingual summary', async () => {
  const sampleBlob = new Blob([new TextEncoder().encode('sirna-clean-output')], { type: 'image/jpeg' });
  const hash = await computeShortSha256(sampleBlob);
  assert.match(hash, /^[0-9A-F]{4}·[0-9A-F]{4}·[0-9A-F]{4}·[0-9A-F]{4}$/);

  const idReceipt = buildReceiptData({
    scoreBefore: 42,
    scoreAfter: 100,
    removedCount: 4,
    bytesSaved: 256000,
    outputSize: 512000,
    removedLabels: ['C2PA Content Credentials', 'EXIF', 'Seedream / ByteDance'],
    originName: 'Seedream',
    lang: 'id',
  });
  assert.equal(idReceipt.scoreText, '—');
  assert.equal(idReceipt.removedLabel, '4 berkurang');
  assert.equal(idReceipt.originNote, 'Pemeriksaan terbatas');
  assert.ok(idReceipt.wipedBadges.includes('BUKAN SERTIFIKAT KEAMANAN'));
  assert.ok(!idReceipt.wipedBadges.some(x => x.includes('WIPED')));

  const enReceipt = buildReceiptData({
    scoreBefore: 55,
    scoreAfter: 100,
    removedCount: 1,
    bytesSaved: 0,
    outputSize: 120000,
    removedLabels: ['OpenAI / ChatGPT'],
    originName: 'OpenAI',
    lang: 'en',
  });
  assert.equal(enReceipt.removedLabel, '1 fewer');
  assert.equal(enReceipt.originNote, 'Limited or unavailable inspection');
});

test('Offline URL safety inspector flags .APK scams, bank phishing lookalikes, shortlinks, and approves clean HTTPS', () => {
  const apk = inspectUrlSafety('Lihat undangan di https://promo-nikah.example/undangan.apk');
  assert.equal(apk.level, 'danger');
  assert.ok(apk.reasonsId.some(r => r.includes('.APK')));

  const phish = inspectUrlSafety('Segera klik https://bca-verifikasi.xyz/tarif-baru');
  assert.equal(phish.level, 'danger');

  const short = inspectUrlSafety('Cek https://bit.ly/sirna-test');
  assert.equal(short.level, 'warn');

  const safe = inspectUrlSafety('Kunjungi https://sirna.limaraya.com/');
  assert.equal(safe.level, 'safe');
  assert.equal(safe.reasonsId.length, 0);
});

test('Document scan enhancer turns shadowed yellow paper into crisp white while preserving dark ink text', () => {
  const w = 64;
  const h = 64;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const isInk = x >= 26 && x <= 34 && y >= 26 && y <= 34;
      rgba[o] = isInk ? 28 : 176;
      rgba[o + 1] = isInk ? 28 : 166;
      rgba[o + 2] = isInk ? 30 : 146;
      rgba[o + 3] = 255;
    }
  }
  const colorOut = enhanceDocumentScanPixels(rgba, w, h, 'color');
  const paperIdx = (4 * w + 4) * 4;
  const inkIdx = (30 * w + 30) * 4;
  assert.ok(colorOut[paperIdx] >= 245 && colorOut[paperIdx + 2] >= 245, 'Paper should normalize to crisp white');
  assert.ok(colorOut[inkIdx] <= 75, 'Dark ink text must stay dark');

  const bwOut = enhanceDocumentScanPixels(rgba, w, h, 'bw');
  assert.equal(bwOut[paperIdx], 255);
  assert.ok(bwOut[inkIdx] <= 55);
});

test('Dec 2026 AI generator signatures & China AIGC metadata standard are detected cleanly', () => {
  const nbBuf = new TextEncoder().encode('c2pa claim_generator Google AI nano-banana-2.1 trainedAlgorithmicMedia');
  const nbScan = scanBuffer(nbBuf, 'image');
  assert.ok(nbScan.hasAI);
  assert.ok(nbScan.found.includes('Gemini / Nano Banana'));
  assert.equal(nbScan.modelHint, 'nano-banana-2.1');
  const nbOrigin = detectOriginSummary(nbScan, null, nbScan.found);
  assert.ok(nbOrigin);
  assert.equal(nbOrigin.headline, 'Dibuat dengan Google Gemini');
  assert.ok(nbOrigin.subtitle?.includes('nano-banana-2.1'));

  const wanBuf = new TextEncoder().encode('{"AIGC":{"Label":"1","ContentProducer":"Alibaba Cloud","ProduceID":"wan-3.0-991"}}');
  const wanScan = scanBuffer(wanBuf, 'image');
  assert.ok(wanScan.hasAI);
  assert.ok(wanScan.found.includes('Qwen / Wan (Alibaba)'));
  assert.ok(wanScan.found.includes('Penanda resmi konten AI'));
  assert.equal(wanScan.modelHint, 'wan-3.0');
  const wanOrigin = detectOriginSummary(wanScan, null, wanScan.found);
  assert.ok(wanOrigin);
  assert.equal(wanOrigin.logo.svgId, 'wan');

  const maiBuf = new TextEncoder().encode('c2pa claim_generator Microsoft Designer mai-image-2.6');
  const maiScan = scanBuffer(maiBuf, 'image');
  assert.ok(maiScan.hasAI);
  assert.ok(maiScan.found.includes('Microsoft MAI / Designer'));
  assert.equal(maiScan.modelHint, 'mai-image-2.6');

  const falBuf = new TextEncoder().encode('c2pa claim_generator fal.ai flux-3-pro');
  const falScan = scanBuffer(falBuf, 'image');
  assert.ok(falScan.hasAI);
  assert.ok(falScan.found.includes('fal.ai'));
  assert.ok(falScan.found.includes('FLUX'));
});

test('estimateSensitiveBodyZones places chest/nipple and genital boxes for face-anchored and headless silhouettes', () => {
  const w = 100;
  const h = 100;
  const mask = new Float32Array(w * h);
  for (let y = 8; y < 92; y++) {
    for (let x = 32; x < 68; x++) {
      mask[y * w + x] = 0.95;
    }
  }

  /* Face-anchored full body */
  const anchored = estimateSensitiveBodyZones({
    mask,
    maskW: w,
    maskH: h,
    faces: [{ x: 0.43, y: 0.08, w: 0.14, h: 0.14 }],
  });
  assert.ok(anchored.some(z => z.kind === 'chest-left' || z.kind === 'chest'));
  assert.ok(anchored.some(z => z.kind === 'chest-right' || z.kind === 'chest'));
  assert.ok(anchored.some(z => z.kind === 'genital'));

  /* Headless / torso-cropped silhouette */
  const headless = estimateSensitiveBodyZones({ mask, maskW: w, maskH: h, faces: [] });
  assert.ok(headless.some(z => z.kind === 'chest-left'));
  assert.ok(headless.some(z => z.kind === 'chest-right'));
  assert.ok(headless.some(z => z.kind === 'genital'));

  /* Empty scene returns no boxes */
  const empty = estimateSensitiveBodyZones({ mask: new Float32Array(w * h), maskW: w, maskH: h });
  assert.equal(empty.length, 0);
});

test('estimateBodyZonesFromPose accurately tracks chest & genital across upright, foreshortened selfie, seated, and upper-body poses', () => {
  const makePose = (pts) => {
    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.05 }));
    for (const [idx, p] of Object.entries(pts)) lm[Number(idx)] = { visibility: 0.95, ...p };
    return lm;
  };

  /* 1. High-angle foreshortened selfie (shoulders close to hips in perspective) */
  const selfie = makePose({
    11: { x: 0.54, y: 0.44 }, // left shoulder
    12: { x: 0.34, y: 0.46 }, // right shoulder
    23: { x: 0.55, y: 0.66 }, // left hip
    24: { x: 0.42, y: 0.68 }, // right hip
    25: { x: 0.59, y: 0.85 }, // left knee
    26: { x: 0.48, y: 0.86 }, // right knee
  });
  const selfieZones = estimateBodyZonesFromPose([selfie]);
  const chestL = selfieZones.find(z => z.kind === 'chest-left');
  const chestR = selfieZones.find(z => z.kind === 'chest-right');
  const gen = selfieZones.find(z => z.kind === 'genital');
  assert.ok(chestL && chestR && gen, 'Should detect chest-left, chest-right, and genital');
  /* Chest center must sit ~29% between shoulder (0.45) and hip (0.67) => ~0.51 */
  const chestCy = chestL.y + chestL.h / 2;
  assert.ok(chestCy > 0.48 && chestCy < 0.56, `Unexpected chest y: ${chestCy}`);
  /* Genital center must sit right past hip midpoint (0.67) toward knees (0.855) => ~0.70 */
  const genCy = gen.y + gen.h / 2;
  assert.ok(genCy > 0.66 && genCy < 0.76, `Unexpected genital y: ${genCy}`);

  /* 2. Upper-body portrait where hips are off-frame => no hallucinated genital box */
  const upperOnly = makePose({
    11: { x: 0.65, y: 0.55 },
    12: { x: 0.35, y: 0.55 },
    23: { x: 0.62, y: 1.25 },
    24: { x: 0.38, y: 1.25 },
  });
  const upperZones = estimateBodyZonesFromPose([upperOnly]);
  assert.ok(upperZones.some(z => z.kind.startsWith('chest')));
  assert.equal(upperZones.some(z => z.kind === 'genital'), false);
});

test('decodeNudeNetOutput decodes exposed chest & genital boxes with NMS, un-letterboxing, and ignores non-target classes', () => {
  const channels = 22;
  const anchors = 4;
  const data = new Float32Array(channels * anchors);

  /* Anchor 0: FEMALE_BREAST_EXPOSED (class 3), score 0.85, center (100, 140), size (40, 36) in 320x320 padded space */
  data[0 * anchors + 0] = 100;
  data[1 * anchors + 0] = 140;
  data[2 * anchors + 0] = 40;
  data[3 * anchors + 0] = 36;
  data[(4 + 3) * anchors + 0] = 0.85;

  /* Anchor 1: Overlapping duplicate FEMALE_BREAST_EXPOSED (class 3), lower score 0.60 -> should be suppressed by NMS */
  data[0 * anchors + 1] = 102;
  data[1 * anchors + 1] = 141;
  data[2 * anchors + 1] = 40;
  data[3 * anchors + 1] = 36;
  data[(4 + 3) * anchors + 1] = 0.60;

  /* Anchor 2: FEMALE_GENITALIA_EXPOSED (class 4), score 0.78, center (120, 230), size (48, 44) */
  data[0 * anchors + 2] = 120;
  data[1 * anchors + 2] = 230;
  data[2 * anchors + 2] = 48;
  data[3 * anchors + 2] = 44;
  data[(4 + 4) * anchors + 2] = 0.78;

  /* Anchor 3: FACE_FEMALE (class 1), score 0.95 -> non-target class, must be ignored */
  data[0 * anchors + 3] = 120;
  data[1 * anchors + 3] = 60;
  data[2 * anchors + 3] = 50;
  data[3 * anchors + 3] = 50;
  data[(4 + 1) * anchors + 3] = 0.95;

  /* Original portrait image: 600x800 (maxSide = 800, scaleToOrig = 800/320 = 2.5) */
  const dets = decodeNudeNetOutput(data, [1, channels, anchors], 600, 800, 320);
  assert.equal(dets.length, 2, 'Should keep 1 breast + 1 genital after NMS & class filter');
  const breast = dets.find(d => d.group === 'chest');
  const genital = dets.find(d => d.group === 'genital');
  assert.ok(breast && genital);
  /* Breast center in orig px = (250, 350) -> normalized (0.417, 0.4375) */
  assert.ok(Math.abs(breast.x + breast.w / 2 - 250 / 600) < 0.02);
  assert.ok(Math.abs(breast.y + breast.h / 2 - 350 / 800) < 0.02);
  /* Genital center in orig px = (300, 575) -> normalized (0.5, 0.71875) */
  assert.ok(Math.abs(genital.x + genital.w / 2 - 0.5) < 0.02);
  assert.ok(Math.abs(genital.y + genital.h / 2 - 575 / 800) < 0.02);
});

const toAb = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

test('Void JPEG scrubber preserves progressive multi-SOS scans and truncates post-EOI Motion Photo payloads', () => {
  const mkSeg = (markerHi, markerLo, payload) => {
    const len = 2 + payload.length;
    const out = Buffer.alloc(4 + payload.length);
    out[0] = markerHi;
    out[1] = markerLo;
    out.writeUInt16BE(len, 2);
    payload.copy(out, 4);
    return out;
  };
  const soi = Buffer.from([0xff, 0xd8]);
  const app1 = mkSeg(0xff, 0xe1, Buffer.from('Exif\x00\x00GPS_SECRET'));
  const app11 = mkSeg(0xff, 0xeb, Buffer.from('c2pa\x00claim_data'));
  const sof2 = mkSeg(0xff, 0xc2, Buffer.from([8, 0, 1, 0, 1, 1, 1, 0x11, 0]));
  const sos1 = Buffer.concat([mkSeg(0xff, 0xda, Buffer.from([1, 1, 0, 0, 0, 0])), Buffer.from([0x12, 0xff, 0x00, 0x34])]);
  const sos2 = Buffer.concat([mkSeg(0xff, 0xda, Buffer.from([1, 1, 0, 1, 63, 0])), Buffer.from([0x56, 0x78])]);
  const eoi = Buffer.from([0xff, 0xd9]);
  const trailing = Buffer.from('0000ftypmp42HIDDEN_MOTION_PHOTO_VIDEO');
  const dirty = Buffer.concat([soi, app1, app11, sof2, sos1, sos2, eoi, trailing]);

  const outBuf = Buffer.from(stripJpegMeta(toAb(dirty)));
  assert.doesNotMatch(outBuf.toString('latin1'), /GPS_SECRET|c2pa|HIDDEN_MOTION_PHOTO/);
  assert.equal(outBuf[outBuf.length - 2], 0xff);
  assert.equal(outBuf[outBuf.length - 1], 0xd9);
  /* Both SOS markers must survive */
  let sosCount = 0;
  for (let i = 0; i < outBuf.length - 1; i++) {
    if (outBuf[i] === 0xff && outBuf[i + 1] === 0xda) sosCount++;
  }
  assert.equal(sosCount, 2);
});

test('Void PNG stripAllAncillary removes pHYs/tIME/eXIf/tEXt/caBX while preserving IHDR/IDAT/IEND', () => {
  const dirtyPng = png([
    chunk('pHYs', Buffer.from([0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1])),
    chunk('tIME', Buffer.from([0x07, 0xea, 12, 3, 1, 2, 3])),
    chunk('tEXt', Buffer.from('Software\x00Adobe Photoshop')),
    chunk('eXIf', Buffer.from('Exif\x00\x00MM')),
    chunk('caBX', Buffer.from('c2pa')),
  ]);
  const out = Buffer.from(stripPngMeta(toAb(dirtyPng), true));
  assert.doesNotMatch(out.toString('latin1'), /pHYs|tIME|tEXt|eXIf|caBX/);
  assert.match(out.toString('latin1'), /IHDR/);
  assert.match(out.toString('latin1'), /IDAT/);
  assert.match(out.toString('latin1'), /IEND/);
});

test('Void WebP lossless scrubber strips EXIF/XMP/C2PA chunks and clears VP8X metadata flags', () => {
  const webpChunk = (fourcc, payload) => {
    const hdr = Buffer.alloc(8);
    hdr.write(fourcc, 0, 4, 'ascii');
    hdr.writeUInt32LE(payload.length, 4);
    const pad = payload.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
    return Buffer.concat([hdr, payload, pad]);
  };
  /* VP8X flags: 0x20(ICCP) | 0x10(Alpha) | 0x08(EXIF) | 0x04(XMP) = 0x3c */
  const vp8xPayload = Buffer.from([0x3c, 0, 0, 0, 1, 0, 0, 1, 0, 0]);
  const chunks = Buffer.concat([
    webpChunk('VP8X', vp8xPayload),
    webpChunk('VP8 ', Buffer.from([1, 2, 3, 4])),
    webpChunk('EXIF', Buffer.from('ExifSecretGPS')),
    webpChunk('XMP ', Buffer.from('<x:xmpmeta>Secret</x:xmpmeta>')),
    webpChunk('ICCP', Buffer.from('icc-profile')),
  ]);
  const hdr = Buffer.alloc(12);
  hdr.write('RIFF', 0, 4, 'ascii');
  hdr.writeUInt32LE(4 + chunks.length, 4);
  hdr.write('WEBP', 8, 4, 'ascii');
  const dirty = Buffer.concat([hdr, chunks]);

  const out = Buffer.from(stripWebpMeta(toAb(dirty)));
  assert.doesNotMatch(out.toString('latin1'), /ExifSecretGPS|<x:xmpmeta>|icc-profile/);
  assert.match(out.toString('latin1'), /VP8 /);
  const vp8xIdx = out.indexOf('VP8X');
  assert.ok(vp8xIdx > 0);
  const flagsAfter = out[vp8xIdx + 8];
  assert.equal(flagsAfter & (0x20 | 0x08 | 0x04), 0, 'ICCP/EXIF/XMP bits must be cleared');
  assert.equal(flagsAfter & 0x10, 0x10, 'Alpha flag bit must be preserved');
});

test('Void SVG sanitizer strips scripts, foreignObject, event handlers, unsafe hrefs, and metadata comments', () => {
  const dirtySvg =
    '<?xml version="1.0"?><!-- Created with Illustrator Secret --><svg xmlns="http://www.w3.org/2000/svg" onload="evil()"><metadata>Author: Alice</metadata><title>Confidential</title><script>alert(1)</script><foreignObject><div>XSS</div></foreignObject><a href="javascript:steal()"><rect width="10" height="10" onclick="track()"/></a><use href="https://evil.test/beacon.svg#x"/></svg>';
  const res = cleanSvgText(dirtySvg);
  const cleaned = typeof res === 'string' ? res : res.cleaned;
  assert.doesNotMatch(cleaned, /<script|foreignObject|onload|onclick|javascript:|evil\.test|Illustrator Secret|Author: Alice|<metadata/i);
  assert.match(cleaned, /<svg/i);
  assert.match(cleaned, /<rect/i);
});

test('Void MP4 scrubber removes nested moov/udta/meta atoms, zeroes mvhd/mdhd timestamps, and patches stco offsets', () => {
  const atom = (type, payload) => {
    const hdr = Buffer.alloc(8);
    hdr.writeUInt32BE(8 + payload.length, 0);
    hdr.write(type, 4, 4, 'ascii');
    return Buffer.concat([hdr, payload]);
  };
  const mvhdPayload = Buffer.alloc(92);
  mvhdPayload.writeUInt32BE(0xdeadbeef, 4); // creation_time
  mvhdPayload.writeUInt32BE(0xcafebabe, 8); // modification_time
  const mvhd = atom('mvhd', mvhdPayload);

  const mdhdPayload = Buffer.alloc(24);
  mdhdPayload.writeUInt32BE(0x11223344, 4); // creation_time
  mdhdPayload.writeUInt32BE(0x55667788, 8); // modification_time
  const mdhd = atom('mdhd', mdhdPayload);

  const udtaNested = atom('udta', Buffer.from('iPhone 17 Pro GPS 106.8,-6.2'));
  const stcoPayload = Buffer.alloc(12);
  stcoPayload.writeUInt32BE(0, 0);
  stcoPayload.writeUInt32BE(1, 4);

  const ftyp = atom('ftyp', Buffer.from('mp42\x00\x00\x00\x00mp42isom'));
  const topMeta = atom('meta', Buffer.from('\x00\x00\x00\x00keys-telemetry'));

  /* Pre-compute mdat offset accurately */
  const stcoDummy = atom('stco', stcoPayload);
  const stblDummy = atom('stbl', stcoDummy);
  const minfDummy = atom('minf', stblDummy);
  const mdiaDummy = atom('mdia', Buffer.concat([mdhd, udtaNested, minfDummy]));
  const trakDummy = atom('trak', mdiaDummy);
  const moovDummy = atom('moov', Buffer.concat([mvhd, udtaNested, trakDummy]));
  const origMdatDataOffset = ftyp.length + topMeta.length + moovDummy.length + 8;

  stcoPayload.writeUInt32BE(origMdatDataOffset, 8);
  const stco = atom('stco', stcoPayload);
  const stbl = atom('stbl', stco);
  const minf = atom('minf', stbl);
  const mdia = atom('mdia', Buffer.concat([mdhd, udtaNested, minf]));
  const trak = atom('trak', mdia);
  const moov = atom('moov', Buffer.concat([mvhd, udtaNested, trak]));
  const mdat = atom('mdat', Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]));

  const dirtyMp4 = Buffer.concat([ftyp, topMeta, moov, mdat]);
  const res = stripMp4Meta(new Uint8Array(dirtyMp4));
  const out = Buffer.from(res.out);
  assert.doesNotMatch(out.toString('latin1'), /iPhone 17 Pro|keys-telemetry/);

  const mvhdIdx = out.indexOf('mvhd');
  assert.ok(mvhdIdx > 0);
  assert.equal(out.readUInt32BE(mvhdIdx + 8), 0, 'mvhd creation_time must be zeroed');
  assert.equal(out.readUInt32BE(mvhdIdx + 12), 0, 'mvhd modification_time must be zeroed');

  const mdhdIdx = out.indexOf('mdhd');
  assert.ok(mdhdIdx > 0);
  assert.equal(out.readUInt32BE(mdhdIdx + 8), 0, 'mdhd creation_time must be zeroed');
  assert.equal(out.readUInt32BE(mdhdIdx + 12), 0, 'mdhd modification_time must be zeroed');

  const stcoIdx = out.indexOf('stco');
  assert.ok(stcoIdx > 0);
  const newOffset = out.readUInt32BE(stcoIdx + 12);
  const newMdatDataIdx = out.indexOf('mdat') + 4;
  assert.equal(newOffset, newMdatDataIdx, 'stco chunk offset must point accurately into shifted mdat data');
});

test('Void FLAC lossless scrubber drops Vorbis Comments and Picture blocks while keeping STREAMINFO & audio frames', () => {
  const flacBlock = (type, payload, isLast = false) => {
    const hdr = Buffer.alloc(4);
    hdr[0] = (isLast ? 0x80 : 0) | (type & 0x7f);
    hdr.writeUIntBE(payload.length, 1, 3);
    return Buffer.concat([hdr, payload]);
  };
  const streamInfo = Buffer.alloc(34, 0x01);
  const vorbis = Buffer.from('ENCODER=AudacitySecretArtist');
  const picture = Buffer.from('CoverArtJPEG');
  const audioFrames = Buffer.from([0xff, 0xf8, 0xca, 0xfe]);
  const dirtyFlac = Buffer.concat([
    Buffer.from('fLaC'),
    flacBlock(0, streamInfo, false),
    flacBlock(4, vorbis, false),
    flacBlock(6, picture, true),
    audioFrames,
  ]);
  const res = stripFlacMeta(new Uint8Array(dirtyFlac));
  const out = Buffer.from(res.out);
  assert.doesNotMatch(out.toString('latin1'), /AudacitySecretArtist|CoverArtJPEG/);
  assert.equal(out[4] & 0x80, 0x80, 'STREAMINFO must be marked as last metadata block');
  assert.deepEqual(out.subarray(out.length - 4), audioFrames);
});

test('Void PDF cleaner strips EmbeddedFiles, JavaScript, OpenAction, PieceInfo, and trailer ID', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([300, 300]);
  doc.setAuthor('Secret User');
  await doc.attach(new Uint8Array([9, 8, 7]), 'secret-attachment.txt', { mimeType: 'text/plain' });
  doc.addJavaScript('evil', 'app.alert("leak");');
  doc.catalog.set(PDFName.of('PieceInfo'), doc.context.obj({ Illustrator: 1 }));
  doc.catalog.set(PDFName.of('OpenAction'), doc.context.obj({ S: 'JavaScript' }));
  const dirtyPdf = new Blob([await doc.save()], { type: 'application/pdf' });

  const cleaned = await cleanPdfBlob(dirtyPdf, { stripAnnotations: true });
  const reloaded = await PDFDocument.load(await cleaned.blob.arrayBuffer(), { updateMetadata: false });
  assert.equal(reloaded.getAuthor(), undefined);
  assert.equal(reloaded.catalog.has(PDFName.of('PieceInfo')), false);
  assert.equal(reloaded.catalog.has(PDFName.of('OpenAction')), false);
  assert.equal(reloaded.catalog.has(PDFName.of('Names')), false);
  assert.equal(reloaded.context.trailerInfo.ID, undefined);
});

test('Void Office scrubber cleans embedded image EXIF, people.xml, w:rsid, PPT speaker notes, and zeroes ZIP dates to 1980', async () => {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    '<w:document w:rsidR="00AA11BB" w:date="2026-12-03T10:00:00Z"><w:body><w:p w:rsidRPr="00CC22DD"><w:t>Kontrak</w:t></w:p></w:body></w:document>',
    { date: new Date('2026-11-20T12:00:00Z') },
  );
  zip.file('word/people.xml', '<w:people><w:person w:author="Secret Reviewer"/></w:people>');
  zip.file('customXml/item1.xml', '<custom>Internal Org ID 99</custom>');
  zip.file('ppt/notesSlides/notesSlide1.xml', '<p:notes><a:t>Jangan baca skrip rahasia ini saat presentasi</a:t></p:notes>');

  const jpgExif = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x0c]),
    Buffer.from('Exif\x00\x00GPS_OK'),
    Buffer.from([0xff, 0xc0, 0x00, 0x0b, 8, 0, 1, 0, 1, 1, 1, 0x11, 0, 0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0, 0x11, 0xff, 0xd9]),
  ]);
  zip.file('word/media/image1.jpg', jpgExif);

  const dirtyBuf = await zip.generateAsync({ type: 'uint8array' });
  const res = await cleanOfficeBlob(new Blob([dirtyBuf]), 'rahasia.pptx');
  const outZip = await JSZip.loadAsync(await res.blob.arrayBuffer());

  assert.equal(outZip.file('word/people.xml'), null);
  assert.equal(outZip.file('customXml/item1.xml'), null);
  const docXml = await outZip.file('word/document.xml').async('string');
  assert.doesNotMatch(docXml, /w:rsid|w:date/);
  const notesXml = await outZip.file('ppt/notesSlides/notesSlide1.xml').async('string');
  assert.doesNotMatch(notesXml, /Jangan baca skrip rahasia/);
  const cleanedImg = Buffer.from(await outZip.file('word/media/image1.jpg').async('uint8array'));
  assert.doesNotMatch(cleanedImg.toString('latin1'), /GPS_OK/);

  const entryDate = outZip.file('word/document.xml').date;
  assert.equal(entryDate.getUTCFullYear(), 1980);
});

test('Void neutral naming produces 10-char cryptographic hex with zero original name/timestamp/sirna leak', () => {
  const outName = buildOutputName('ktp-budi-santoso-2026.jpg', 'image', 'image/webp', 'neutral', 0);
  assert.match(outName, /^[0-9a-f]{10}\.webp$/);
  assert.doesNotMatch(outName, /ktp|budi|santoso|2026|sirna|clean/i);
});

test('RAM-only LLM Prompt Vault masks secrets/PII/custom terms consistently and restores LLM replies cleanly', () => {
  const prompt =
    'Tolong cek config Project Phoenix untuk budi@contoh.id NIK 3171051203900001 IP 10.24.8.15 dengan key sk-proj_1234567890abcdef1234 dan Project Phoenix lagi.';
  const res = anonymizeTextForLlm(prompt, 'Project Phoenix');
  assert.ok(res.totalReplaced >= 5);
  assert.doesNotMatch(res.anonymized, /Project Phoenix|budi@contoh\.id|3171051203900001|10\.24\.8\.15|sk-proj_123456/);
  /* Consistent deterministic token count for repeated terms in same session */
  assert.equal(res.anonymized.split('[TERM_1]').length - 1, 2);

  const simulatedLlmReply = res.anonymized.replace('Tolong cek config', 'Berikut perbaikan config');
  const restored = restoreAnonymizedText(simulatedLlmReply, res.vault);
  assert.match(restored.restored, /Project Phoenix/);
  assert.match(restored.restored, /budi@contoh\.id/);
  assert.match(restored.restored, /3171051203900001/);
  assert.match(restored.restored, /sk-proj_1234567890abcdef1234/);
  assert.doesNotMatch(restored.restored, /\uE100|\uE101/);
});

test('Zoom/pan viewport math preserves focal point under cursor and clamps pan bounds cleanly', () => {
  const start = { zoom: 1, tx: 0, ty: 0 };
  const zoomed = zoomAtPoint(start, 2, 160, 120, 800, 600, 500, 400);
  assert.equal(zoomed.zoom, 2);
  /* Cursor sits left/top of stage center (400, 300), so image translates positive toward cursor anchor */
  assert.ok(zoomed.tx > 0 && zoomed.ty > 0, `Expected positive translation, got tx=${zoomed.tx}, ty=${zoomed.ty}`);

  const maxed = clampViewportTransform({ zoom: 99, tx: 9999, ty: -9999 }, 800, 600, 500, 400);
  assert.equal(maxed.zoom, MAX_ZOOM);
  assert.ok(maxed.tx <= (500 * MAX_ZOOM - 800) / 2 + 36);
  assert.ok(maxed.ty >= -((400 * MAX_ZOOM - 600) / 2 + 36));

  const fitted = clampViewportTransform({ zoom: 1.0002, tx: 42, ty: -28 }, 800, 600, 500, 400);
  assert.deepEqual(fitted, { zoom: MIN_ZOOM, tx: 0, ty: 0 });
});

test('OCR preprocessor suppresses cyan e-KTP background and amplifies dark ink contrast', () => {
  const W = 80;
  const H = 30;
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const isText = y >= 10 && y <= 18 && x >= 15 && x <= 45;
      if (isText) {
        rgba[idx] = 28;
        rgba[idx + 1] = 32;
        rgba[idx + 2] = 36;
      } else {
        /* Cyan e-KTP guilloche background */
        rgba[idx] = 105;
        rgba[idx + 1] = 205;
        rgba[idx + 2] = 238;
      }
      rgba[idx + 3] = 255;
    }
  }
  const processed = preprocessOcrPixels(rgba, W, H);
  const bgLum = processed[0];
  const textLum = processed[(14 * W + 25) * 4];
  assert.ok(bgLum >= 195, `Expected bright suppressed background, got ${bgLum}`);
  assert.ok(textLum <= 25, `Expected crisp dark ink text, got ${textLum}`);
  assert.ok(bgLum - textLum >= 175, `Insufficient ink/bg separation: ${bgLum - textLum}`);
});

test('alignKtpBoxesFromLayout places tight value-only boxes without overlapping labels, photo, or non-sensitive rows', () => {
  const row = (y0, y1, parts) => ({
    text: parts.map(p => p[0]).join(' '),
    x0: parts[0][1],
    y0,
    x1: parts[parts.length - 1][2],
    y1,
    words: parts.map(([text, x0, x1]) => ({ text, x0, y0, x1, y1 })),
  });
  const lines = [
    row(0.16, 0.20, [['NIK', 0.04, 0.10], [':', 0.26, 0.27], ['3171051203900001', 0.285, 0.56]]),
    row(0.22, 0.255, [['Nama', 0.04, 0.12], [':', 0.27, 0.28], ['BUDI', 0.30, 0.38], ['SANTOSO', 0.39, 0.52]]),
    row(0.265, 0.30, [['Tempat/Tgl', 0.04, 0.18], ['Lahir', 0.19, 0.26], [':', 0.27, 0.28], ['JAKARTA,', 0.30, 0.43], ['12-03-1990', 0.44, 0.59]]),
    row(0.31, 0.345, [['Jenis', 0.04, 0.11], ['kelamin', 0.12, 0.21], [':', 0.27, 0.28], ['LAKI-LAKI', 0.30, 0.45]]),
    row(0.355, 0.39, [['Alamat', 0.04, 0.14], [':', 0.27, 0.28], ['JL.', 0.30, 0.35], ['MERDEKA', 0.36, 0.48], ['NO.10', 0.49, 0.57]]),
    row(0.40, 0.43, [['RT/RW', 0.06, 0.15], [':', 0.27, 0.28], ['001/002', 0.30, 0.41]]),
    row(0.44, 0.47, [['Kel/Desa', 0.06, 0.17], [':', 0.27, 0.28], ['MENTENG', 0.30, 0.44]]),
    row(0.48, 0.51, [['Kecamatan', 0.06, 0.19], [':', 0.27, 0.28], ['MENTENG', 0.30, 0.44]]),
    row(0.52, 0.55, [['Agama', 0.04, 0.12], [':', 0.27, 0.28], ['ISLAM', 0.30, 0.39]]),
    row(0.65, 0.68, [['JAKARTA', 0.72, 0.84], ['SELATAN', 0.85, 0.94]]),
    row(0.69, 0.72, [['01-01-2026', 0.76, 0.90]]),
  ];
  const faces = [{ x: 0.74, y: 0.25, w: 0.15, h: 0.29 }];
  const res = alignKtpBoxesFromLayout(lines, faces, 'blur', '🙈', 0.75, 1000);
  assert.equal(res.anchored, true);

  const nik = res.boxes.find(b => b.label === 'NIK');
  const nama = res.boxes.find(b => b.label === 'Nama');
  const ttl = res.boxes.find(b => b.label === 'TTL');
  const addr = res.boxes.find(b => b.label === 'Alamat');
  const sig = res.boxes.find(b => b.label === 'Tanda Tangan');
  assert.ok(nik && nama && ttl && addr && sig);

  /* Value-only horizontal precision & zero overlap with portrait photo */
  assert.ok(nama.x >= 0.285 && nama.x + nama.w <= 0.665, `Nama misaligned: x=${nama.x}, x2=${nama.x + nama.w}`);
  assert.ok(ttl.x >= 0.285 && ttl.x + ttl.w <= 0.665, `TTL misaligned: x=${ttl.x}, x2=${ttl.x + ttl.w}`);
  assert.ok(addr.x >= 0.285 && addr.x + addr.w <= 0.665, `Alamat crossed photo/label: x=${addr.x}, x2=${addr.x + addr.w}`);

  /* Vertical row isolation: never spill across rows */
  assert.ok(nik.y + nik.h <= 0.222, `NIK spilled into Nama: y2=${nik.y + nik.h}`);
  assert.ok(ttl.y + ttl.h <= 0.312, `TTL spilled into Jenis Kelamin: y2=${ttl.y + ttl.h}`);
  assert.ok(addr.y + addr.h <= 0.52, `Alamat spilled into Agama: y2=${addr.y + addr.h}`);
  assert.ok(sig.y >= 0.724, `Tanda Tangan overlapped date/city: sig.y=${sig.y}`);
});

test('extractSensitiveBoxesFromLayout bounds only matched PII values including spaced OCR-confused NIK and HP', () => {
  const lines = [
    {
      text: 'NIK : 3171 0512 O390 0001',
      x0: 0.05,
      y0: 0.18,
      x1: 0.62,
      y1: 0.22,
      words: [
        { text: 'NIK', x0: 0.05, y0: 0.18, x1: 0.11, y1: 0.22 },
        { text: ':', x0: 0.25, y0: 0.18, x1: 0.26, y1: 0.22 },
        { text: '3171', x0: 0.28, y0: 0.18, x1: 0.35, y1: 0.22 },
        { text: '0512', x0: 0.36, y0: 0.18, x1: 0.43, y1: 0.22 },
        { text: 'O390', x0: 0.44, y0: 0.18, x1: 0.51, y1: 0.22 },
        { text: '0001', x0: 0.52, y0: 0.18, x1: 0.60, y1: 0.22 },
      ],
    },
    {
      text: 'No. HP: 0812-3456-7890',
      x0: 0.05,
      y0: 0.30,
      x1: 0.58,
      y1: 0.34,
      words: [
        { text: 'No.', x0: 0.05, y0: 0.30, x1: 0.10, y1: 0.34 },
        { text: 'HP:', x0: 0.11, y0: 0.30, x1: 0.17, y1: 0.34 },
        { text: '0812-3456-7890', x0: 0.28, y0: 0.30, x1: 0.58, y1: 0.34 },
      ],
    },
    {
      text: 'Plat B 1234 ABC',
      x0: 0.05,
      y0: 0.42,
      x1: 0.42,
      y1: 0.46,
      words: [
        { text: 'Plat', x0: 0.05, y0: 0.42, x1: 0.12, y1: 0.46 },
        { text: 'B', x0: 0.15, y0: 0.42, x1: 0.18, y1: 0.46 },
        { text: '1234', x0: 0.19, y0: 0.42, x1: 0.29, y1: 0.46 },
        { text: 'ABC', x0: 0.30, y0: 0.42, x1: 0.40, y1: 0.46 },
      ],
    },
  ];
  const boxes = extractSensitiveBoxesFromLayout(lines, 'blur', '🙈', 0.75, 2000);
  assert.equal(boxes.length, 3);
  const nik = boxes.find(b => b.label === 'NIK');
  const hp = boxes.find(b => b.label === 'No. HP');
  const plat = boxes.find(b => b.label === 'Plat Nomor');
  assert.ok(nik && hp && plat);
  assert.ok(nik.x >= 0.27 && nik.x + nik.w <= 0.62);
  assert.ok(hp.x >= 0.27 && hp.x + hp.w <= 0.60);
  assert.ok(plat.x >= 0.14 && plat.x + plat.w <= 0.42);
});

test('Multi-turn anonymizeTextForLlm with existingVault prevents token collisions and restores accurately', () => {
  const turn1 = anonymizeTextForLlm('Hubungi alice@sirna.id dan kode rahasia ACME Corp', ['ACME Corp']);
  assert.equal(turn1.anonymized, 'Hubungi [EMAIL_1] dan kode rahasia [TERM_1]');
  assert.equal(turn1.vault.length, 2);

  const turn2 = anonymizeTextForLlm('Forward ke bob@sirna.id, salin alice@sirna.id, vendor ACME Corp & Beta LLC', ['ACME Corp', 'Beta LLC'], turn1.vault);
  assert.equal(turn2.anonymized, 'Forward ke [EMAIL_2], salin [EMAIL_1], vendor [TERM_1] & [TERM_2]');
  assert.equal(turn2.vault.length, 4);

  const restored = restoreAnonymizedText('Reply to [EMAIL_1] & [EMAIL_2] for [TERM_1] / [TERM_2]', turn2.vault);
  assert.equal(restored.restored, 'Reply to alice@sirna.id & bob@sirna.id for ACME Corp / Beta LLC');
  assert.equal(restored.count, 4);
});

test('cleanPdfBlob counts Document ID when stripping trailerInfo.ID only PDF', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([200, 200]);
  doc.context.trailerInfo.ID = doc.context.obj([
    PDFHexString.of('0123456789ABCDEF0123456789ABCDEF'),
    PDFHexString.of('FEDCBA9876543210FEDCBA9876543210'),
  ]);
  const bytes = await doc.save();
  const res = await cleanPdfBlob(new Blob([bytes], { type: 'application/pdf' }));
  assert.ok(res.removedFields.includes('Document ID'), `Expected Document ID in removedFields, got ${JSON.stringify(res.removedFields)}`);
  const reloaded = await PDFDocument.load(await res.blob.arrayBuffer());
  assert.equal(reloaded.context.trailerInfo.ID, undefined);
});

test('cleanSvgText strips iframe, object, embed, vbscript/data:text/html URIs, and CSS external spy pixels', () => {
  const dirty = [
    '<svg xmlns="http://www.w3.org/2000/svg">',
    '<style>.a{background:url("https://tracker.evil/pixel.png")}</style>',
    '<iframe src="https://evil.example"></iframe>',
    '<embed src="https://evil.example/a.swf" />',
    '<a xlink:href="vbscript:msgbox(1)">bad</a>',
    '<a href="data:text/html,<script>alert(1)</script>">xss</a>',
    '<rect width="10" height="10" style="fill:url(http://spy.test/1.gif)"/>',
    '</svg>',
  ].join('\n');
  const { cleaned, removed } = cleanSvgText(dirty);
  assert.doesNotMatch(cleaned, /<iframe/i);
  assert.doesNotMatch(cleaned, /<embed/i);
  assert.doesNotMatch(cleaned, /vbscript:/i);
  assert.doesNotMatch(cleaned, /data:text\/html/i);
  assert.doesNotMatch(cleaned, /tracker\.evil|spy\.test/i);
  assert.ok(removed.includes('Iframe SVG'));
  assert.ok(removed.includes('Embed SVG'));
  assert.ok(removed.includes('Script URI'));
  assert.ok(removed.includes('External CSS tracking URL'));
});

test('stripM4aMeta handles 64-bit extended atom size (size === 1) cleanly without throwing', () => {
  const mkBox32 = (type, payload) => {
    const out = new Uint8Array(8 + payload.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, out.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(payload, 8);
    return out;
  };
  const mkBox64 = (type, payload) => {
    const out = new Uint8Array(16 + payload.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, 1, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    dv.setBigUint64(8, BigInt(out.length), false);
    out.set(payload, 16);
    return out;
  };
  const ftyp = mkBox32('ftyp', new Uint8Array([0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0]));
  const udta = mkBox32('udta', new Uint8Array([1, 2, 3, 4]));
  const mvhd = mkBox32('mvhd', new Uint8Array(12));
  const moovPayload = new Uint8Array(mvhd.length + udta.length);
  moovPayload.set(mvhd, 0);
  moovPayload.set(udta, mvhd.length);
  const moov = mkBox64('moov', moovPayload);
  const mdat = mkBox64('mdat', new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd]));

  const full = new Uint8Array(ftyp.length + moov.length + mdat.length);
  full.set(ftyp, 0);
  full.set(moov, ftyp.length);
  full.set(mdat, ftyp.length + moov.length);

  const { out, removed } = stripM4aMeta(full);
  assert.ok(removed.includes('Atom udta'));
  assert.ok(out.length < full.length);
});

test('extForMime maps video/mp4 and video/quicktime accurately', () => {
  assert.equal(extForMime('clip', 'video/mp4'), '.mp4');
  assert.equal(extForMime('clip', 'video/quicktime'), '.mov');
});

test('evaluateOriginTrust verifies official origin, localhost dev, unauthorized mirrors, and framed embeds', () => {
  assert.equal(evaluateOriginTrust('sirna.limaraya.com', 'https:', false).status, 'official');
  assert.equal(evaluateOriginTrust('sirna.limaraya.com', 'http:', false).status, 'unofficial-mirror');
  assert.equal(evaluateOriginTrust('sirna.limaraya.com', 'https:', true).status, 'unofficial-mirror');
  assert.equal(evaluateOriginTrust('localhost', 'http:', false).status, 'local-dev');
  assert.equal(evaluateOriginTrust('127.0.0.1', 'http:', false).status, 'local-dev');
  assert.equal(evaluateOriginTrust('fake-sirna-clone.example', 'https:', false).status, 'unofficial-mirror');
});

test('createWebMcpTools exposes 4 read-only local privacy tools and executes accurately', async () => {
  const tools = createWebMcpTools();
  assert.equal(tools.length, 4);
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
  }
  const caps = await tools[0].execute({});
  assert.equal(caps.officialUrl, 'https://sirna.limaraya.com/');
  assert.equal(caps.privacyGuarantee.bytesUploaded, null);

  const cleaned = await tools[1].execute({
    text: 'Halo\u200B https://instagram.com/p/123/?igsh=abc&utm_source=ig',
  });
  assert.equal(cleaned.invisibleCharsRemoved, 1);
  assert.equal(cleaned.trackingParamsRemoved, 2);

  const safety = await tools[2].execute({
    text: 'Unduh undangan https://brimo-verifikasi.xyz/undangan.apk sekarang',
  });
  assert.equal(safety.level, 'danger');

  const masked = await tools[3].execute({
    text: 'NIK 3171051203900001 dan email user@sirna.id',
  });
  assert.equal(masked.totalMasked, 2);
  assert.doesNotMatch(String(masked.maskedText), /3171051203900001|user@sirna\.id/);
});

test('Incomplete inspections cannot be treated as clean', () => {
  assert.equal(computeAiVerdict({hasAI:false,found:[],types:[]}, null), 'metadata-only');
  assert.equal(computeAiVerdict({hasAI:false,found:[],types:[]}, {limited:true}), 'metadata-only');
});
test('Receipt reports bounded findings instead of safety scores', () => {
  const report = buildReceiptData({ scoreBefore: 0, scoreAfter: 100, remainingCount: 2, limited: true, removedCount: 1, bytesSaved: 0, outputSize: 123, removedLabels: [], lang: 'en' });
  assert.equal(report.scoreText, '2+');
  assert.equal(report.originNote, 'Limited or unavailable inspection');
  assert.ok(report.wipedBadges.includes('NOT A SAFETY CERTIFICATE'));
});

test('Custom vault terms are literal even with regex metacharacters; restoration does not interpolate dollars', () => {
  const raw='Alpha (a+)+b and Alpha aaab';
  const result=anonymizeTextForLlm(raw,['(a+)+b']);
  assert.match(result.anonymized,/\[TERM_1\]/);
  assert.match(result.anonymized,/aaab/);
  assert.equal(restoreAnonymizedText(result.anonymized,result.vault).restored,raw);
  const restored=restoreAnonymizedText('x [TERM_1] y [TERM_1]',[{token:'[TERM_1]',original:'$& $1',category:'test'}]);
  assert.equal(restored.restored,'x $& $1 y $& $1');
  assert.equal(restored.count,2);
});
