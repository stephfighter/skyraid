'use strict';
// CHROMIUM=/usr/bin/chromium node tests/journal.cjs
// Each run uses a temporary browser context. Static files are served entirely
// through Playwright routing, without a network connection or running server.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const base='http://skyraid.test/';
const legacy={plane:2,credits:2810,cleared:0,record:9100,muted:true,
  gun:2,armor:1,missile:2,bomb:1};

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const file=path.resolve(root,url.pathname.slice(1)||'index.html');
      if (url.origin!==new URL(base).origin || !file.startsWith(root+path.sep)) {
        errors.push('Unexpected request '+url);
        return route.abort();
      }
      return route.fulfill({path:file});
    });
    await page.addInitScript(seed=>{
      if(!localStorage.getItem('skyraid.campaign.v1')) {
        localStorage.setItem('skyraid.campaign.v1',JSON.stringify(seed));
      }
      let time=0;
      const frame=requestAnimationFrame.bind(window);
      performance.now=()=>time;
      // Only accelerate the simulation. Playwright still uses normal frames.
      window.requestAnimationFrame=fn=>{
        if(fn.name!=='animate') return frame(fn);
        window.advance=()=>{time+=100; fn(time);};
      };
    },legacy);

    const btn=name=>page.locator('[data-action="'+name+'"]').first();
    const click=name=>btn(name).click();
    const escape=()=>page.keyboard.press('Escape');
    const expectMode=async mode=>assert.equal(await page.locator('#game').getAttribute('data-mode'),mode);
    const campaign=()=>page.evaluate(()=>['skyraid.campaign.v1','skyraid.campaign.v1.1']
      .map(key=>JSON.parse(localStorage.getItem(key))));
    const flights=()=>page.evaluate(()=>Object.keys(localStorage)
      .filter(k=>k.startsWith('skyraid.flight.')).sort().map(k=>JSON.parse(localStorage.getItem(k))));
    const frames=n=>page.evaluate(n=>{
      for(let i=0;i<n&&document.querySelector('#game').dataset.mode==='flight';i++) advance();
    },n);
    const download=async name=>{
      const [file]=await Promise.all([page.waitForEvent('download'),click(name)]);
      return fs.readFile(await file.path());
    };
    const upload=async buffer=>{
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('import')]);
      await chooser.setFiles({name:'flights.json',mimeType:'application/json',buffer});
      await page.locator('#game[data-mode="log"]').waitFor();
    };

    await page.goto(base+'?qa=1');
    assert.equal(await page.locator('.record b').textContent(),'009100');
    // Trigger a normal save, then check V1 remains intact.
    await click('volume');
    await click('volume');
    const saved=await campaign();
    assert.deepEqual(saved,[legacy,{...legacy,difficulty:1,weapon:0}]);
    await click('log');
    await click('lab');
    await click('setVersion');
    await click('trial');
    await expectMode('flight');
    assert.match(await page.locator('.flightLabel').textContent(),/1\.0\.0/);
    assert.equal(await btn('special').count(),0);
    await frames(2);
    await escape();
    await expectMode('pause');
    await escape();
    await frames(1800);
    await expectMode('report');
    const [classic]=await flights();
    assert.equal(classic.version,'1.0.0');
    assert.equal(classic.result,'loss');
    assert.equal(classic.pauses,1);
    assert.equal(classic.pilot,'qa');
    assert.equal(classic.credits,0);
    assert.deepEqual(await campaign(),saved);
    await escape();
    await expectMode('lab');

    // Fly the current engine with manual controls and a fresh aircraft.
    await click('setVersion');
    await click('setWeapon');
    await click('trial');
    assert.match(await page.locator('.flightLabel').textContent(),/1\.1\.0/);
    await page.keyboard.down('Space');
    await page.keyboard.down('c');
    await page.evaluate(()=>{
      const press=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}));
      let old;
      for(let t=0;t<1800&&document.querySelector('#game').dataset.mode==='flight';t++){
        const next=Math.floor((t+8)/16)%2?'ArrowDown':'ArrowUp';
        if(next!==old) {
          if(old) press('keyup',old);
          press('keydown',next);
          old=next;
        }
        advance();
      }
      press('keyup',old);
    });
    await page.keyboard.up('c');
    await page.keyboard.up('Space');
    await expectMode('report');
    const modern=(await flights()).find(r=>r.version==='1.1.0');
    assert.equal(modern.result,'win');
    assert.equal(modern.mode,'test');
    assert.ok(modern.specials>0 && modern.shots>0 && modern.earned>0);
    assert.equal(modern.credits,0);
    assert.equal(modern.gun+modern.armor+modern.missile+modern.bomb,0);
    assert.deepEqual(await campaign(),saved);
    await click('labReturn');

    await click('compare');
    await expectMode('compare');
    const before=await flights();
    const benchmark=before.filter(r=>r.pilot==='auto');
    assert.equal(benchmark.length,3);
    assert.equal(benchmark.filter(r=>r.scenario==='baseline').length,2);
    assert.ok(benchmark.find(r=>r.scenario==='armed').specials>0);
    await click('details:2');
    await click('replay');
    await frames(3);
    await escape();
    await click('quit');
    await expectMode('details');
    await click('replay');
    await page.keyboard.press('Space');
    await click('speed');
    assert.match(await btn('speed').textContent(),/×4/);
    await frames(500);
    await expectMode('details');
    assert.equal(await page.locator('#message').textContent(),'Fin de la relecture');
    await escape();
    await expectMode('compare');
    await click('log');
    await expectMode('log');
    assert.deepEqual(await flights(),before);
    assert.deepEqual(await campaign(),saved);

    // Check downloads, restore from disk and make repeated imports idempotent.
    await click('archive');
    const json=await download('json');
    const csv=await download('csv');
    assert.equal(JSON.parse(json).flights.length,5);
    assert.equal(csv.toString().trim().split(/\r?\n/).length,6);
    await click('clear');
    await click('erase');
    assert.deepEqual(await flights(),[]);
    await click('archive');
    await upload(json);
    await click('archive');
    await upload(json);
    assert.deepEqual(await flights(),before);
    await page.goto(base+'?journal=1');
    await expectMode('log');
    await click('details:0');
    await click('replay');
    await frames(1900);
    await expectMode('details');
    assert.equal(await page.locator('#message').textContent(),'Fin de la relecture');
    await escape();
    await click('archive');
    await click('toggle');
    await page.goto(base+'?test=1');
    await expectMode('lab');
    await click('trial');
    await frames(60);
    await escape();
    await click('quit');
    await expectMode('lab');
    await escape();
    await expectMode('log');
    await escape();
    await expectMode('home');
    assert.deepEqual(await campaign(),saved);
    assert.deepEqual(await flights(),before);
    assert.deepEqual(errors,[]);
    console.log('OK: V1 save migration, two isolated trial engines, comparison, replay, exports, import, opt-out.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
