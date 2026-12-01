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
  assert.match(wb, /2 Lapis Deteksi AI 2026/);
  assert.match(wb, /Terapkan perubahan/);
  assert.match(wb, /Unduh hasil/);
  assert.match(wb, /Sedang melihat versi asli/);
  assert.match(app, /metaedit\.isMetaDirty\(\)/);
  assert.match(cleaner, /File video rusak atau bukan MP4\/MOV yang valid/);
  assert.match(cleaner, /Video terlalu besar untuk dibersihkan di memori browser/);
});

test('Sirna v2 SEO, Dissolving Frame branding, reduced-motion and reduced-transparency fallbacks', async () => {
  const html = await text('index.html');
  const css = await text('src/style.css');
  const sitemap = await text('public/sitemap.xml');
  const robots = await text('public/robots.txt');
  const manifest = await text('public/assets/manifest.webmanifest');
  assert.match(html, /rel="canonical" href="https:\/\/sirna\.limaraya\.com\/"/);
  assert.match(html, /property="og:image" content="https:\/\/sirna\.limaraya\.com\/assets\/og-image\.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /type="application\/ld\+json"/);
  assert.match(sitemap, /https:\/\/sirna\.limaraya\.com\//);
  assert.match(robots, /Sitemap: https:\/\/sirna\.limaraya\.com\/sitemap\.xml/);
  assert.match(manifest, /"theme_color":"#E8452C"/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/);
});
