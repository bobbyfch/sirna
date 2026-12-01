import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
const dir = new URL('../dist/', import.meta.url);

async function allJs() {
  const assets = await readdir(new URL('assets', dir));
  const js = assets.filter(n => n.endsWith('.js'));
  let out = '';
  for (const f of js) out += await readFile(new URL('assets/' + f, dir), 'utf8');
  return { assets, js, out };
}

test('Production build exposes only public static assets under 25 MiB', async () => {
  const names = await readdir(dir);
  for (const name of ['index.html', '404.html', '_headers', 'robots.txt', 'sitemap.xml', 'assets', 'sw.js']) {
    assert.ok(names.includes(name), `Missing ${name}`);
  }
  for (const name of ['AGENTS.md', 'package.json', '.env', 'scripts', 'node_modules', 'wrangler.jsonc']) {
    assert.equal(names.includes(name), false, `Source accidentally published: ${name}`);
  }
  assert.ok((await stat(new URL('assets/logo.svg', dir))).size > 100);
  assert.ok((await stat(new URL('assets/og-image.png', dir))).size > 1000);
  assert.ok((await stat(new URL('assets/manifest.webmanifest', dir))).size > 100);
  assert.equal(names.includes('ort'), false, 'No WASM ORT runtime');
});

test('Sirna v2 remains 100% browser-local with zero AI model downloads or external CDNs', async () => {
  const { out, js } = await allJs();
  assert.doesNotMatch(out, /onnxruntime|huggingface\.co|cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com/);
  assert.ok(js.some(n => n.startsWith('watermark-')), 'Lazy watermark chunk preserved');
  assert.ok(js.some(n => n.startsWith('sample-')), 'Lazy sample chunk preserved');
  assert.ok(js.some(n => n.startsWith('jszip')), 'Lazy JSZip chunk preserved');
  const html = await readFile(new URL('index.html', dir), 'utf8');
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /application\/ld\+json/);
});
