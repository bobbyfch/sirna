import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const text = async (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Sirna v2 Workbench preserves file-first, 4-tool rail, version chips and explicit apply contract', async () => {
  const wb = await text('src/components/Workbench.tsx');
  const home = await text('src/components/HomeView.tsx');
  const app = await text('src/App.tsx');
  const cleaner = await text('src/engine/cleaner.ts');
  assert.match(home, /id="homeModeRail"/);
  assert.match(home, /id="dropZone"/);
  assert.match(home, /id="textCleanerStage"/);
  assert.match(home, /id="docSampleRow"/);
  assert.match(home, /id="sampleTextBtn"/);
  assert.match(wb, /id="toolBar"/);
  assert.match(wb, /id="shellVersions"/);
  assert.match(wb, /id="primaryBtn"/);
  assert.match(wb, /id="saveDock"/);
  assert.match(wb, /id="privacyReceipt"/);
  assert.match(wb, /id="promptCard"/);
  assert.match(wb, /id="copyPromptBtn"/);
  assert.match(wb, /id="inspectorDisclosure"/);
  assert.match(wb, /id="c2paXrayBox"/);
  assert.match(wb, /id="redactPanel"/);
  assert.match(wb, /data-target-kb=/);
  assert.match(wb, /Provenance inspection limits/);
  assert.match(wb, /Terapkan perubahan/);
  assert.match(wb, /Unduh hasil/);
  assert.match(wb, /Sedang melihat versi asli/);
  assert.match(home, /id="airgapPill"/);
  assert.match(home, /<WorkflowSteps current="choose"\s*\/>/);
  assert.match(wb, /<WorkflowSteps current="review"\s*\/>/);
  assert.match(wb, /Seret di foto atau pilih preset/);
  const header = await text("src/components/AppHeader.tsx");
  assert.match(home, /<AppHeader/);
  assert.match(header, /id="burnSessionBtn"/);
  assert.match(header, /id="autoBurnBtn"/);
  assert.match(home, /id="instantVoidToggle"/);
  assert.doesNotMatch(home, /id="voidDeck"/);
  assert.match(header, /id="ephemeralToggle"/);
  assert.ok(home.indexOf('id="dropZone"') < home.indexOf('id="homeModeRail"'));
  assert.match(home, /id="llmVaultBtn"/);
  assert.match(home, /id="customTermsInput"/);
  assert.match(wb, /<AppHeader/);
  assert.match(wb, /id="voidDiffCard"/);
  assert.match(wb, /id="downloadBurnBtn"/);
  const sw = await text('public/sw.js');
  assert.match(sw, /sirna-v12-zerotrace/);
  assert.match(app, /metaedit\.isMetaDirty\(\)/);
  assert.match(app, /id="unofficialMirrorBanner"/);
  assert.match(app, /registerSirnaWebMcp\(\)/);
  assert.match(cleaner, /File video rusak atau bukan MP4\/MOV yang valid/);
  assert.match(cleaner, /Video terlalu besar untuk dibersihkan di memori browser/);
});

test('Sirna Zero-Trace SEO, Obsidian branding, reduced-motion and reduced-transparency fallbacks', async () => {
  const html = await text('index.html');
  const css = await text('src/style.css');
  const sitemap = await text('public/sitemap.xml');
  const robots = await text('public/robots.txt');
  const manifest = await text('public/assets/manifest.webmanifest');
  assert.match(html, /rel="canonical" href="https:\/\/sirna\.limaraya\.com\/"/);
  assert.match(html, /\/\.well-known\/agent-card\.json/);
  assert.match(html, /property="og:image" content="https:\/\/sirna\.limaraya\.com\/assets\/og-image\.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /type="application\/ld\+json"/);
  assert.match(sitemap, /https:\/\/sirna\.limaraya\.com\//);
  assert.match(robots, /Sitemap: https:\/\/sirna\.limaraya\.com\/sitemap\.xml/);
  assert.match(manifest, /"theme_color":"#0B0B0D"/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/);
});

test('Quiet Privacy shares a borderless header, contextual toolbar and qualified results', async () => {
  const header = await text('src/components/AppHeader.tsx');
  const wb = await text('src/components/Workbench.tsx');
  const home = await text('src/components/HomeView.tsx');
  const css = await text('src/style.css');
  assert.match(header, /aria-expanded=\{open\}/);
  assert.match(header, /document\.addEventListener\("pointerdown"/);
  assert.match(header, /trigger\.current\?\.focus\(\)/);
  assert.match(css, /\.sirna-header-glass, \.sirna-tool-rail \{[^}]*border: 0/s);
  assert.match(css, /height: 44px; min-width: 44px/);
  assert.ok(wb.indexOf('id="toolBar"') > wb.indexOf('Media Stage'));
  assert.doesNotMatch(wb, /Safe to share · 0 traces left/);
  assert.match(home, /Before you share/);
  assert.match(home, /sirna-import-settings/);
});

test('Privacy hardening distinguishes limited evidence and failure from success', async () => {
  const wb = await text('src/components/Workbench.tsx');
  const receipt = await text('src/engine/receipt.ts');
  const app = await text('src/App.tsx');
  assert.match(wb, /useState<RedactStyle>\("solid"\)/);
  assert.match(wb, /inspectionLimited/);
  assert.doesNotMatch(wb, /Verified camera photo/);
  assert.doesNotMatch(receipt, /LOCAL·VERIFIED|0 TRACKERS · VERIFIED/);
  assert.match(app, /sessionEpoch\.current \+= 1/);
  assert.match(app, /await Promise\.allSettled\(\[\.\.\.pendingHistory\.current\]\)/);
  assert.doesNotMatch(app, /navigator\.clipboard\.writeText\(""\)/);
});

test('Quiet Privacy workspace keeps one reachable dock and collapses technical details', async () => {
  const wb = await text('src/components/Workbench.tsx');
  const css = await text('src/style.css');
  assert.match(wb, /<footer id="saveDock"/);
  assert.match(wb, /<details id="privacyReceipt"/);
  assert.match(wb, /<details id="exportOptions"/);
  assert.match(wb, /redactionPending/);
  assert.doesNotMatch(wb, /@phosphor-icons/);
  assert.match(css, /@media \(min-width: 768px\)/);
  assert.match(css, /@media \(min-width: 1024px\)/);
  assert.match(css, /#panel-cleaner #shellImg \{ max-height: min\(48dvh, 420px\); \}/);
});

test('Global history preference has one owner and examples are disclosed',async()=>{
  const home=await text('src/components/HomeView.tsx');
  const header=await text('src/components/AppHeader.tsx');
  const wb=await text('src/components/Workbench.tsx');
  assert.match(header,/id="ephemeralToggle"/);
  assert.doesNotMatch(home,/id="ephemeralToggle"/);
  assert.match(home,/id="examplesDisclosure"/);
  assert.match(wb,/redactionPending \? \(/);
  assert.match(wb,/!redactionPending && !isWorking && autoScanMode === null/);
});
