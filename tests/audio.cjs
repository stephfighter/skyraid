'use strict';
// node build.js && CHROMIUM=/usr/bin/chromium node tests/audio.cjs
// Test the bundled release offline using real MP3 decoding and browser playback.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({offline:true,viewport:{width:1280,height:720}});
    const errors=[];
    page.setDefaultTimeout(15000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>{
      if(!route.request().isNavigationRequest()) {
        errors.push('Unexpected request '+route.request().url());
        return route.abort();
      }
      return route.fulfill({path:path.resolve(__dirname,'../dist/index.html')});
    });
    await page.addInitScript(()=>{
      window.starts=[];
      const play=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        starts.push({duration:this.buffer.duration,loop:this.loop,offset:args[1]||0});
        return play.apply(this,args);
      };
    });
    await page.goto('http://skyraid.test/?qa=1');
    const legacy={plane:1,credits:2490,record:24560,weapon:3,difficulty:2,muted:false};
    await page.evaluate(data=>localStorage.setItem('skyraid.campaign.v1.1',JSON.stringify(data)),legacy);
    await page.reload();
    assert.equal(await page.locator('.record b').textContent(),'024560');
    const click=action=>page.locator('[data-action="'+action+'"]').first().click();
    const key=k=>page.keyboard.press(k);
    const mode=()=>page.locator('#game').getAttribute('data-mode');
    const track=id=>page.waitForFunction(id=>{
      const duration=SkyBank[id][0]/48000;
      return starts.some(s=>s.loop&&Math.abs(s.duration-duration)<.001);
    },id);
    const count=()=>page.evaluate(()=>starts.filter(s=>s.loop).length);
    const close=()=>page.locator('.skyMixer').waitFor({state:'detached'});
    assert.equal(await count(),0);
    await click('mixer');
    await track('hangar');
    assert.equal(await page.locator('.mixTrack option').count(),11);
    await page.locator('.mixTrack select').selectOption('neon');
    await page.locator('.mixPlay').click();
    await track('neon');
    await page.locator('.mixNext').click();
    await track('glacier');
    await page.locator('#mix-music').focus();
    await key('ArrowLeft');
    await key('ArrowDown');
    await key('ArrowRight');
    await key('Escape');
    await close();
    assert.equal(await mode(),'home');
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>SkyAudio.levels()),{music:65,effects:80});
    await click('missions');
    await click('fly:0');
    await track('azur');
    await key('p');
    await click('mixer');
    await page.locator('.mixPlay').click();
    await track('hangar');
    await key('Escape');
    await close();
    assert.equal(await mode(),'pause');
    const pausedAt=await count();
    await key('p');
    await page.waitForFunction(n=>starts.filter(s=>s.loop).length>n,pausedAt);
    assert.ok(await page.evaluate(()=>starts.filter(s=>s.loop).at(-1).offset>0));
    await page.evaluate(()=>SkyAudio.effect('warning'));
    await track('boss');
    await key('p');
    await click('quit');
    await key('m');
    await page.locator('.mixMute').click();
    await key('Escape');
    await close();
    await page.reload();
    await click('missions');
    assert.equal(await count(),0);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('skyraid.campaign.v1.1'))),legacy);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('skyraid.campaign.v1.2')).weapon),3);
    await click('volume');
    await track('hangar');

    const checked=await page.evaluate(async()=>{
      const ctx=new OfflineAudioContext(2,1,48000);
      for(const [id,[length,b64]] of Object.entries(SkyBank)) {
        const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
        const clip=await ctx.decodeAudioData(bytes.buffer);
        if(Math.abs(clip.length-length)>48 || !clip.getChannelData(0).some(v=>Math.abs(v)>.04))
          throw Error('Incorrect duration or silent clip '+id);
      }
      return Object.keys(SkyBank).length;
    });
    assert.equal(checked,33);
    assert.deepEqual(errors,[]);
    console.log('OK: 33 embedded clips, music transitions, mute, pause, previews, focus and saved mix.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
