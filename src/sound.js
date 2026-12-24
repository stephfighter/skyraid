// All instruments and effects are recorded audio. The mixer uses the audio
// clock, independent of fixed simulation ticks and accelerated replays.
window.SkyAudio = (() => {
  'use strict';
  const tracks = [
    ['hangar','Avant le départ','Hangar'],
    ['azur','Plein ciel','01 · Archipel d’Azur'],
    ['canyon','Rase-mottes','02 · Canyon rouge'],
    ['neon','Minuit électrique','03 · Néo-Lumière'],
    ['glacier','Vent polaire','04 · Col du Nord'],
    ['delta','Sous la canopée','05 · Delta sauvage'],
    ['storm','Ligne de grain','06 · Mer d’orage'],
    ['magma','Point de fusion','07 · Cœur de magma'],
    ['orbit','Dernière orbite','08 · Orbite zéro'],
    ['boss','Sur la cible','Boss'],
    ['nemesis','Face à Némésis','Boss final']
  ].map(([id,title,label])=>({id,title,label}));
  const preference='skyraid.audio.v1';
  const levels={music:70,effects:75};
  try {
    const saved=JSON.parse(localStorage.getItem(preference));
    for (const key of Object.keys(levels)) {
      if (Number.isInteger(saved?.[key]) && saved[key]>=0 && saved[key]<=100) levels[key]=saved[key];
    }
  } catch { /* Settings still work in memory. */ }

  let ctx, master, musicBus, effectBus, duck;
  let muted=false, paused=false, stage=null, scene='hangar', previewId=null;
  let current=null, pending=null, position=0, shot=0, blast=0, epoch=0;
  const clips=new Map(), voices=new Set(), recent=new Map();
  const isTrack=id=>tracks.some(t=>t.id===id);
  const hidden=()=>document.hidden;
  const volume=key=>(levels[key]/100)**1.5;
  function gain(dest,value) {
    const node=ctx.createGain();
    node.gain.value=value;
    node.connect(dest);
    return node;
  }
  function setLevel(key,value) {
    if (!Object.hasOwn(levels,key) || !Number.isFinite(value)) return;
    levels[key]=Math.max(0,Math.min(100,Math.round(value)));
    try { localStorage.setItem(preference,JSON.stringify(levels)); } catch {}
    if (!ctx) return;
    const channel=key==='music'?musicBus:effectBus;
    channel.gain.setTargetAtTime(volume(key),ctx.currentTime,.012);
    if (key==='music') sync();
  }

  // Local bank, so the single HTML file and file:// builds need no fetch.
  // Cache short clips, but retain at most three decoded stereo themes.
  function decode(id) {
    if (clips.has(id)) return clips.get(id);
    const data=window.SkyBank?.[id];
    if (!data) return Promise.resolve(null);
    const task=(async()=>{
      try {
        const binary=atob(data[1]);
        const bytes=new Uint8Array(binary.length);
        for (let i=0;i<bytes.length;i++) bytes[i]=binary.charCodeAt(i);
        return await ctx.decodeAudioData(bytes.buffer);
      } catch {return null;}
    })();
    clips.set(id,task);
    const themes=[...clips.keys()].filter(isTrack);
    if (themes.length>3) clips.delete(themes.find(k=>k!==id && k!==scene && k!==previewId));
    return task;
  }
  function unlock(silent=false) {
    mute(silent);
    if (!ctx) {
      try {
        const Context=window.AudioContext||window.webkitAudioContext;
        ctx=new Context();
        const limiter=ctx.createDynamicsCompressor();
        limiter.threshold.value=-7;
        limiter.knee.value=5;
        limiter.ratio.value=12;
        limiter.attack.value=.003;
        limiter.release.value=.15;
        limiter.connect(ctx.destination);
        master=gain(limiter,muted||hidden()?0:1);
        musicBus=gain(master,volume('music'));
        effectBus=gain(master,volume('effects'));
        duck=gain(musicBus,1);
      } catch {ctx=null;return;}
    }
    if (ctx.state==='suspended' || ctx.state==='interrupted') ctx.resume().catch(()=>{});
    sync();
  }

  function wanted() {
    return muted || hidden() || !levels.music ? null : previewId || (paused?null:scene);
  }
  function fade(node,length) {
    const now=ctx.currentTime;
    node.fader.gain.cancelScheduledValues(now);
    node.fader.gain.setTargetAtTime(0,now,length/5);
    node.source.stop(now+length);
  }
  function stopSong(remember,fadeTime) {
    if (!current) return;
    if (remember && !current.preview && current.id===scene && current.source.loop) {
      position=(ctx.currentTime-current.started)%current.source.loopEnd;
    }
    fade(current,fadeTime);
    current=null;
  }
  function sync() {
    if (!ctx) return;
    const id=wanted();
    if (current && (current.id!==id || current.preview!==!!previewId)) stopSong(true,paused ? .06 : .22);
    if (!id || current || pending===id) return;
    pending=id;
    decode(id).then(buffer=>{
      if (pending!==id) return;
      pending=null;
      if (!buffer || current || id!==wanted()) return;
      const source=ctx.createBufferSource();
      source.buffer=buffer;
      source.loop=isTrack(id);
      // A few decoders leave encoder padding at the end of MP3s.
      source.loopEnd=Math.min(buffer.duration,SkyBank[id][0]/48000);
      const offset=previewId?0:position;
      const fader=gain(duck,0);
      const now=ctx.currentTime;
      fader.gain.setTargetAtTime(id==='hangar' ? .84 : 1,now,source.loop ? .042 : .007);
      source.connect(fader);
      current={id,source,fader,started:now-offset,preview:!!previewId};
      source.onended=()=>{
        fader.disconnect();
        if (current?.source!==source) return;
        current=null;
        if (!source.loop) scene=null;
      };
      source.start(now,offset);
    });
  }
  function change(id,force=false) {
    if (scene===id && !force) return;
    stopSong(false,id===null ? .11 : .26);
    position=0;
    scene=id;
    sync();
  }
  function quiet() {
    epoch++;
    recent.clear();
    if (!ctx) return;
    for (const v of voices) fade(v,.035);
    voices.clear();
    duck.gain.cancelScheduledValues(ctx.currentTime);
    duck.gain.setTargetAtTime(1,ctx.currentTime,.03);
  }
  function music(index) {
    const flight=Number.isInteger(index);
    if (!flight && stage===null && scene===index && !paused) return;
    stage=flight?index:null;
    paused=false;
    shot=blast=0;
    quiet();
    change(flight?tracks[stage+1].id:index,true);
    if (flight) sample('flyby',.42,1,-.38,0,.45);
  }
  function pause(value) {
    paused=!!value;
    if (paused) quiet();
    sync();
  }
  function silence() {
    if (!ctx) return;
    if (muted||hidden()) quiet();
    master.gain.setTargetAtTime(muted||hidden()?0:1,ctx.currentTime,.005);
    sync();
  }
  function mute(value) {
    if (muted===!!value) return;
    muted=!!value;
    silence();
  }
  document.addEventListener('visibilitychange',silence);
  function preview(id) {
    previewId=isTrack(id)?id:null;
    sync();
  }

  // Leave room for short, important warnings. Attenuation is applied to
  // music only and never modifies either of the player's saved levels.
  function lowerMusic(amount,hold) {
    if (!ctx||muted||hidden()||!levels.effects) return;
    const g=duck.gain,t=ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(amount,t,.014);
    g.setTargetAtTime(1,t+hold,.115);
  }
  function sample(id,level,rate=1,pan=0,delay=0,sweepTo=pan) {
    if (!ctx||muted||hidden()||!levels.effects||ctx.state==='closed') return;
    const stamp=epoch,time=ctx.currentTime;
    decode(id).then(buffer=>{
      if (!buffer||stamp!==epoch||muted||!levels.effects||voices.size>=24) return;
      const source=ctx.createBufferSource(), start=Math.max(ctx.currentTime,time+delay);
      source.buffer=buffer;
      source.playbackRate.value=rate;
      const fader=gain(effectBus,level), voice={source,fader};
      if ((pan||sweepTo) && ctx.createStereoPanner) {
        const p=ctx.createStereoPanner();
        p.pan.setValueAtTime(pan,start);
        if (pan!==sweepTo) p.pan.linearRampToValueAtTime(sweepTo,start+buffer.duration/rate);
        source.connect(p);
        p.connect(fader);
      } else source.connect(fader);
      voices.add(voice);
      source.onended=()=>{ voices.delete(voice); fader.disconnect(); };
      source.start(start);
    });
  }
  const limits={shot:.069,explosion:.055,nav:.06,combo:.14,missile:.13,laser:.09,pickup:.08};
  function effect(name,{plane=0,x=240,boost=false,kind,hp}={}) {
    // Scene changes still apply while muted, including in an old replay.
    if (name==='warning') change(stage===7?'nemesis':'boss');
    if (name==='destroy') change(null);
    if (!ctx||muted||hidden()||!levels.effects) return;
    const now=ctx.currentTime;
    if (limits[name] && now-(recent.get(name)??-1)<limits[name]) return;
    const continuous=name==='shot' && now-(recent.get('shot')??-1)<.25;
    recent.set(name,now);
    const pan=Math.max(-.68,Math.min(.68,(x-240)/350));
    switch(name) {
      case 'nav': sample('ui',.14);break;
      case 'ok': sample('ok',.21);break;
      case 'refused': sample('ui',.32,.56);break;
      case 'shot': {
        const i=shot++%4;
        const id=plane===2?2+i%2:plane===1?i%2:i%2+1;
        const rate=[1.04,1.23,.95][plane]*[1,.965,1.03,.99][i]*(boost?1.13:1);
        // Keep the first shot tactile without burying the lead during autofire.
        const level=(plane===2 ? .17 : .13)*(continuous ? .63 : 1);
        sample('gun'+id,level,rate,pan*.4);
        break;
      }
      case 'missile': sample('rocket',.21,1.42,pan*.5,0,.36);break;
      case 'salvo':
        for (let i=0;i<4;i++) sample('rocket',.28,1+i*.074,pan*.4,i*.068,.44);
        break;
      case 'rocket':
        sample('napalm',.39,1.18,pan,.01,.3);
        sample('rocket',.43,.79,pan,0,.44);
        break;
      case 'cluster': sample('pop',.36,.74,pan);sample('flak',.53,1.18,.25,.17);break;
      case 'pierce': sample('beam',.51,.85,pan,0,.5);break;
      case 'napalm': sample('napalm',.6,.68,pan,0,.18);sample('crash',.23,.7,.25,.35);break;
      case 'explosion': {
        const rate=[1.38,1.14,1.51,1.25][blast++%4];
        sample('crash',.33,rate,pan);
        break;
      }
      case 'combo': sample('combo',.25,1.13);break;
      case 'pickup':
        sample('bonus',.32,kind==='repair' ? .84 : kind==='star' ? 1.26 : 1,pan*.3);
        break;
      case 'hit':
        lowerMusic(.58,.14);
        sample('hit',.61);
        if (hp===1) sample('warning',.22,1.36,0,.14);
        break;
      case 'warning': lowerMusic(.43,.88);sample('warning',.39);break;
      case 'laser': sample('beam',.45,.64,.48,0,-.25);break;
      case 'bomb':
        lowerMusic(.53,.43);
        sample('bomb',.63);sample('blasts',.48,1.46,0,.16);
        break;
      case 'phase': lowerMusic(.6,.32);sample('phase',.49,1,.21);break;
      case 'destroy':
        sample('blasts',.89,hp===0?1.43:1);
        if (hp!==0) {
          sample('crash',.45,1.35,.52,.24);
          sample('crash',.44,.78,.28,.54);
        }
        break;
    }
  }
  return {unlock,mute,pause,music,effect,tracks,preview,setLevel,levels:()=>({...levels}),
    example:()=>sample('bonus',.32)};
})();
