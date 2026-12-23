// Optional integration test. Serve the game locally and run with Playwright.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page = await browser.newPage({viewport:{width:1024,height:576}});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('response', r=>{if(r.status()>=400) errors.push(r.url())});
    await page.addInitScript(() => {
      // Run the unmodified game at 10 synthetic renders per second. The
      // simulation still executes its normal six fixed steps per frame.
      let now=0;
      const raf=window.requestAnimationFrame.bind(window);
      performance.now=()=>now;
      window.requestAnimationFrame=fn=>{
        if(fn.name!=='animate') return raf(fn);
        window.advance=()=>{now+=100; fn(now)};
      };
    });
    const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('skyraid.campaign.v1.1')));
    const click=action=>page.locator('[data-action="'+action+'"]').first().click();
    const mode=()=>page.locator('#game').getAttribute('data-mode');
    const key=k=>page.keyboard.press(k);
    const url=new URL(process.env.APP||'http://127.0.0.1:3000/');
    url.searchParams.set('qa','1');
    await page.goto(url.href);
    await click('volume');
    await key('ArrowDown');await key('Enter');
    assert.equal(await mode(),'hangar');
    await click('equip:2');
    assert.equal((await data()).plane,2);
    await click('equip:0');
    await key('Escape');
    await key('ArrowUp');await key('Enter');
    assert.equal(await mode(),'missions');
    assert.equal(await page.locator('.missions button:disabled').count(),7);
    await key('Enter');
    assert.equal(await mode(),'flight');
    await key('KeyX');
    await page.evaluate(()=>advance());
    assert.equal(await page.locator('#bombs').textContent(),'1');
    await key('p');assert.equal(await mode(),'pause');
    await key('Escape');assert.equal(await mode(),'flight');
    await key('p');await click('restart');
    const fly=()=>page.evaluate(()=>{
      const press=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}));
      press('keydown','Space');
      let old;
      for(let tick=0;tick<1500 && document.querySelector('#game').dataset.mode==='flight';tick++) {
        const direction=Math.floor((tick+6)/12)%2?'ArrowDown':'ArrowUp';
        if(direction!==old) {
          if(old) press('keyup',old);
          press('keydown',direction);
          old=direction;
        }
        advance();
      }
      press('keyup','Space');
      press('keyup',old);
    });
    await fly();
    assert.equal(await mode(),'report');
    const first=await data();
    assert.equal(first.cleared,1);
    assert.ok(first.credits>1500 && first.record>0);
    await click('missions');
    assert.equal(await page.locator('.missions button:disabled').count(),6);
    await click('fly:0');await fly();
    const replay=await data();
    assert.equal(replay.credits-first.credits,first.credits-1500,'No second first-clear bonus');
    await click('shop');await click('buy:2');
    const purchase=await data();
    assert.equal(purchase.missile,1);
    assert.equal(purchase.credits,replay.credits-900);
    await page.reload();
    assert.deepEqual(await data(),purchase);
    await click('missions');
    assert.equal(await page.locator('.tile.lit').getAttribute('data-action'),'fly:1');
    await click('fly:1');
    await page.evaluate(()=>{for(let n=0;n<1500;n++) advance()});
    assert.equal(await page.locator('.popup h1').textContent(),'Mission échouée');
    assert.equal((await data()).cleared,1);
    // Test a standard virtual controller through the browser's real menu,
    // input, simulation and journaling paths, including a mid-flight unplug.
    await click('missions');
    await page.evaluate(()=>{
      const pad={axes:[0,0],buttons:[],connected:true};
      Object.defineProperty(navigator,'getGamepads',{value:()=>[null,pad]});
      advance();
      pad.buttons[0]={pressed:true};
      advance();
      pad.axes=[.42,-.8];
      pad.buttons[2]={pressed:true};
      pad.buttons[1]={pressed:true};
      for(let i=0;i<12;i++) advance();
      pad.connected=false;
      advance();
    });
    assert.equal(await mode(),'pause');
    await click('quit');
    const json=await page.evaluate(()=>{
      const rows=Flights.journal(localStorage).rows();
      return Flights.encode(rows);
    });
    const {flights}=JSON.parse(json);
    assert.equal(flights.length,5);
    assert.ok(flights.every(r=>r.pilot==='qa' && r.mode==='campaign'));
    const padFlight=flights.find(r=>r.devices.includes('pad'));
    assert.equal(padFlight.result,'quit');
    assert.equal(padFlight.pauses,1);
    assert.equal(padFlight.bombs,1);
    assert.equal(padFlight.specials,1);
    assert.ok(padFlight.shots>0);
    assert.ok(padFlight.inputs.some(([,x,y])=>x>0 && x<127 && y<0 && y>-127));
    assert.deepEqual(errors,[]);
    if(process.env.SKYRAID_LOG) require('node:fs').writeFileSync(process.env.SKYRAID_LOG,json);
    console.log('OK: campaign, hangar, pause, bomb, first clear, shop, save, unlock, defeat, virtual controller and QA log.');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
