// Requires a built app, Chromium and ExifTool installed on PATH.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const exif = (...args) => execFileSync('exiftool', args, {encoding:'utf8'});
exif('-ver'); // fail clearly when independent tool is missing
const dir = await mkdtemp(join(tmpdir(), 'sirna-oracle-'));
const input = join(dir, 'synthetic.jpg');
const output = join(dir, 'output.jpg');
const url = 'http://127.0.0.1:4180/';
const server = spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4180'],{stdio:'ignore'});
let browser;
try {
  let ready = false;
  for (let i=0;i<60;i++) {
    try { if ((await fetch(url)).ok) { ready=true; break; } } catch {}
    await new Promise(r=>setTimeout(r,250));
  }
  assert.ok(ready,'preview unavailable');
  browser = await chromium.launch({headless:true});
  const page = await browser.newPage({acceptDownloads:true,serviceWorkers:'block'});
  const unexpected=[];
  await page.route('**/*', async route=>{
    const req=route.request(), target=new URL(req.url());
    if (['http:','https:'].includes(target.protocol) &&
      (target.origin!==new URL(url).origin || !['GET','HEAD'].includes(req.method()) || req.postData() || target.href.includes('SIRNA_SYNTHETIC_CANARY'))) {
      unexpected.push(req.method()+' '+target.origin);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(url,{waitUntil:'networkidle'});
  const data=await page.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=64;c.height=48;
    const ctx=c.getContext('2d');ctx.fillStyle='#456789';ctx.fillRect(0,0,64,48);
    return c.toDataURL('image/jpeg').split(',')[1];
  });
  await writeFile(input,Buffer.from(data,'base64'));
  exif('-overwrite_original','-GPSLatitude=1.2345','-GPSLatitudeRef=N','-GPSLongitude=2.3456','-GPSLongitudeRef=E','-Artist=SIRNA_SYNTHETIC_CANARY','-Make=TestCamera',input);
  const read=(file)=>JSON.parse(exif('-j','-a','-G1','-s',file))[0];
  const before=read(input);
  const sensitive=(meta)=>Object.entries(meta).filter(([key,value])=>/^(GPS:|.*:(Artist|Make)$)/.test(key) || String(value).includes('SIRNA_SYNTHETIC_CANARY'));
  assert.ok(sensitive(before).length>=3,'fixture has no planted metadata');
  await page.locator('#fileInput').setInputFiles(input);
  await page.locator('#primaryBtn').waitFor({state:'visible',timeout:30000});
  await page.waitForFunction(()=>!document.querySelector('#primaryBtn').disabled);
  const dl=page.waitForEvent('download',{timeout:30000});
  await page.locator('#primaryBtn').click();
  await (await dl).saveAs(output);
  const after=read(output);
  assert.deepEqual(sensitive(after),[],'recognized synthetic metadata survived');
  assert.equal(after['File:ImageWidth'],before['File:ImageWidth']);
  assert.equal(after['File:ImageHeight'],before['File:ImageHeight']);
  assert.deepEqual(unexpected,[],'unexpected network requests');
  console.log('PASS: independent JPEG EXIF/GPS fixture; not evidence for all formats.');
} finally {
  await browser?.close();server.kill('SIGTERM');
  await rm(dir,{recursive:true,force:true});
}
