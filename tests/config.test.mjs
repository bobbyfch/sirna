import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
const read = async path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Worker static assets and branch-safe deployment scripts', async () => {
  const config = JSON.parse(await read('wrangler.jsonc'));
  const pkg = JSON.parse(await read('package.json'));
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.not_found_handling, '404-page');
  assert.match(pkg.scripts['deploy:ci'], /predeploy/);
  if (pkg.devDependencies?.wrangler) {
    assert.match(pkg.devDependencies.wrangler, /^4\.\d+\.\d+$/);
    assert.equal(JSON.parse(await read('package-lock.json')).packages['node_modules/wrangler'].version, pkg.devDependencies.wrangler);
    assert.match(pkg.scripts['deploy:ci'], /&& wrangler deploy$/);
    assert.doesNotMatch(pkg.scripts['deploy:ci'], /npx/);
  } else {
    assert.match(pkg.scripts['deploy:ci'], /wrangler@4\.153\.0/);
  }
  assert.equal(pkg.private, true);
  assert.ok(pkg.dependencies.react, 'React 19 dependency present');
  assert.ok(pkg.dependencies['lucide-react'], 'lucide-react dependency present');
});

test('Security headers and CSP remain local-only without CDN', async () => {
  const headers = await read('public/_headers');
  assert.match(headers, /Content-Security-Policy:/);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.doesNotMatch(headers, /cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com/);
});

test('Sirna v2 React 19 entry, strict TypeScript and file inputs are wired', async () => {
  const tsconfig = JSON.parse(await read('tsconfig.json'));
  assert.equal(tsconfig.compilerOptions.strict, true);
  assert.equal(tsconfig.compilerOptions.jsx, 'react-jsx');
  const html = await read('index.html');
  const app = await read('src/App.tsx');
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(app, /id="fileInput"/);
  assert.match(app, /id="videoInput"/);
  assert.match(app, /id="folderInput"/);
});
