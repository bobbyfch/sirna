// Browser QA: npm run build && npm run test:responsive
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const url='http://127.0.0.1:4179/';
const shots=process.env.SIRNA_QA_SCREENSHOTS || 'qa-screenshots';
await mkdir(shots,{recursive:true});
const viteBin=fileURLToPath(new URL('../node_modules/vite/bin/vite.js',import.meta.url));
const server=spawn(process.execPath,[viteBin,'preview','--host','127.0.0.1','--port','4179'],{stdio:'ignore'});
let browser;
const errors=[];
const widths=[320,360,390,600,768,1024,1280,1920];
const viewports=[...widths.map(width=>({width,height:width>=1024?900:800})),{width:844,height:390}];
try{
  let ready=false;
  for(let i=0;i<60;i++){
    try{if((await fetch(url)).ok){ready=true;break;}}catch{}
    await new Promise(r=>setTimeout(r,250));
  }
  assert.ok(ready,'Preview unavailable');
  const channel=process.env.SIRNA_QA_BROWSER_CHANNEL;
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(channel?{channel}:{})});
  for(const viewport of viewports) for(const theme of ['light','dark']){
    const label=viewport.width+'x'+viewport.height+'-'+theme;
    const page=await browser.newPage({viewport,colorScheme:theme,acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce'});
    await page.addInitScript(({theme})=>{localStorage.setItem('sirna-theme',theme);}, {theme});
    const unexpected=[];
    await page.route('**/*',async route=>{
      const req=route.request(),target=new URL(req.url());
      if(['http:','https:'].includes(target.protocol)&&(target.origin!==new URL(url).origin||!['GET','HEAD'].includes(req.method())||req.postData()||target.href.includes('SIRNA_SYNTHETIC_CANARY'))){
        unexpected.push(req.method()+' '+target.origin);return route.abort();
      }
      return route.continue();
    });
    page.on('pageerror',err=>errors.push(label+': '+err.message));
    try{
      await page.goto(url,{waitUntil:'networkidle'});
      await page.waitForFunction(expected=>document.documentElement.classList.contains('dark')===(expected==='dark'),theme);
      await page.evaluate(()=>document.fonts.ready);
      const inside=async (selector,vertical=true)=>{
        const rect=await page.locator(selector).boundingBox();
        assert.ok(rect && rect.x>=-1 && rect.x+rect.width<=viewport.width+1 && (!vertical || (rect.y>=-1 && rect.y+rect.height<=viewport.height+1)),label+' outside viewport '+selector+' '+JSON.stringify(rect));
        return rect;
      };
      const overflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' horizontal overflow');
      await inside('#homeTopBar .sirna-header-glass');
      await inside('#heroSection .sirna-workflow');
      assert.equal(await page.locator('#voidDeck').count(),0);
      if(viewport.height>=600)await inside('#pickLabel');
      await overflow();
      await page.screenshot({path:shots+'/'+label+'-home.png',animations:'disabled'});
      await page.locator('[data-home-mode="docs"]').click();
      await page.waitForFunction(()=>document.querySelector('[data-home-mode="docs"]')?.getAttribute('aria-pressed')==='true');
      if(viewport.height<600){
        await page.waitForFunction(()=>{
          const stage=document.querySelector('.sirna-stage')?.getBoundingClientRect();
          const header=document.querySelector('#homeTopBar .sirna-header-glass')?.getBoundingClientRect();
          return !!stage&&!!header&&stage.top>=header.bottom+20&&stage.top<140;
        });
      }else{
        await page.waitForFunction(()=>{
          const stage=document.querySelector('.sirna-stage')?.getBoundingClientRect();
          const header=document.querySelector('#homeTopBar .sirna-header-glass')?.getBoundingClientRect();
          return !!stage&&!!header&&stage.top>=header.bottom+20&&stage.top<innerHeight;
        });
      }
      await overflow();
      await page.locator('[data-home-mode="all"]').click();
      await page.waitForFunction(()=>document.querySelector('[data-home-mode="all"]')?.getAttribute('aria-pressed')==='true');
      await page.click('#headerSettingsBtn');
      await page.locator('#headerSettingsPanel [data-lang="en"]').click();
      await page.waitForFunction(()=>document.documentElement.lang==='en');
      await page.locator('#headerSettingsPanel [data-lang="id"]').click();
      await page.waitForFunction(()=>document.documentElement.lang==='id');
      await page.keyboard.press('Escape');
      await page.locator('#headerSettingsPanel').waitFor({state:'hidden'});
      assert.equal(await page.locator('#headerSettingsPanel').isVisible(),false);
      await page.locator('#examplesDisclosure > summary').click();
      await page.click('#sampleBtn');
      await page.locator('#primaryBtn').waitFor({state:'visible',timeout:30000});
      await page.waitForFunction(()=>!document.querySelector('#primaryBtn')?.disabled);
      await page.waitForFunction(()=>document.activeElement?.id==='editorBackBtn');
      await overflow();
      await inside('#editorTopBar .sirna-header-glass',viewport.height>=600);
      // The page has scrolled to the focused editor after import, so the stepper may sit above the viewport.
      await inside('#panel-cleaner .sirna-workflow',false);
      await inside('#saveDock',viewport.height>=600);
      await inside('#primaryBtn',viewport.height>=600);
      await page.screenshot({path:shots+'/'+label+'-workbench.png',animations:'disabled'});
      assert.equal(await page.locator('#privacyReceipt').getAttribute('open'),null);
      await page.locator('#privacyReceipt > summary').click();
      assert.equal(await page.locator('#privacyReceipt').evaluate(el=>el.open),true);
      if(viewport.height>=600)await inside('#primaryBtn');
      await page.locator('#privacyReceipt > summary').click();
      await page.locator('#advancedSettings > summary').click();
      await page.locator('[data-format="image/webp"]').click();
      await page.waitForFunction(()=>document.querySelector('#primaryBtn')?.textContent?.trim()==='Terapkan perubahan');
      if(viewport.height>=600)await inside('#primaryBtn');
      await page.click('#primaryBtn');
      await page.waitForFunction(()=>document.querySelector('#primaryBtn')?.textContent?.trim()==='Unduh hasil' && !document.querySelector('#primaryBtn')?.disabled,null,{timeout:30000});
      const [download]=await Promise.all([
        page.waitForEvent('download',{timeout:30000}),
        page.locator('#primaryBtn').click({timeout:10000}),
      ]);
      assert.equal(await download.failure(),null,label+' download failed');
      assert.ok(download.suggestedFilename().endsWith('.webp'),label+' wrong export format');
      await page.click('#shellVersions button[data-v="Asli"]');
      assert.equal(await page.locator('#primaryBtn').isVisible(),false,label+' original download');
      await page.click('#shellVersions button[data-v="Bersih"]');
      await page.click('[data-tool-switch="redact"]');
      await page.locator('#redactPanel').waitFor({state:'visible'});
      await page.screenshot({path:shots+'/'+label+'-redact.png',animations:'disabled'});
      await page.click('#headerSettingsBtn');
      await page.click('#editorThemeBtn');
      await page.waitForFunction(old=>document.documentElement.classList.contains('dark')!==(old==='dark'),theme);
      await page.keyboard.press('Escape');
      await page.click('#headerSettingsBtn');
      await page.click('#editorHistoryBtn');
      await page.waitForFunction(()=>document.querySelector('#historySection')?.open===true);
      assert.deepEqual(unexpected,[],label+' unexpected network request');
      console.log('PASS '+label);
    }catch(error){console.error('FAIL '+label+': '+error.message);await page.screenshot({path:shots+'/'+label+'-failure.png',animations:'disabled'}).catch(()=>{});errors.push(label+': '+error.message);}
    finally{await page.close();}
  }
  if(errors.length)throw Error(errors.join('\n'));
}finally{await browser?.close();server.kill('SIGTERM');}
