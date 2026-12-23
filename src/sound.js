// SKYRAID • Four-channel arcade score plus a dedicated effects bus.
// The game unlocks the context inside an input gesture. No asset fetches.
(() => {
  'use strict';
  let ctx, output, noise, score, timer;
  let muted = false, paused = false, stage = null;
  let step = 0, next = 0, lastBlast = -1, lastCombo = -1, comboTone = 0;
  const hz = key => 440 * 2 ** ((key - 69) / 12);

  function unlock(silent = false) {
    mute(silent);
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      try {
        ctx = new Context();
        output = ctx.createGain();
        output.gain.value = muted ? 0 : .68;
        output.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i=0; i<samples.length; ++i) samples[i] = Math.random()*2 - 1;
      } catch {
        ctx = null;
        return;
      }
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
    sync();
  }

  function mute(value) {
    if (muted === !!value) return;
    muted = !!value;
    if (ctx) output.gain.setTargetAtTime(muted ? 0 : .68, ctx.currentTime, .005);
    sync();
  }

  function envelope(bus, t, length, level, hold) {
    const env = ctx.createGain();
    const gain = env.gain;
    gain.setValueAtTime(0,t);
    gain.linearRampToValueAtTime(level,t+.004);
    if (hold) gain.linearRampToValueAtTime(level*.65,t+length*.72);
    gain.exponentialRampToValueAtTime(.0001,t+length);
    env.connect(bus);
    return env;
  }

  function tone(bus,t,wave,start,end,length,volume,hold=false) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(start,t);
    if (end !== start) osc.frequency.exponentialRampToValueAtTime(end,t+length);
    osc.connect(envelope(bus,t,length,volume,hold));
    osc.start(t);
    osc.stop(t+length+.002);
  }

  function hiss(bus,t,length,volume,cutoff,high=false) {
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    src.buffer = noise;
    filter.type = high ? 'highpass' : 'lowpass';
    filter.frequency.setValueAtTime(cutoff,t);
    if (!high) filter.frequency.exponentialRampToValueAtTime(100,t+length);
    src.connect(filter);
    filter.connect(envelope(bus,t,length,volume,false));
    src.start(t);
    src.stop(t+length+.002);
  }

  // Each sector has its own tempo, tonic, 8-bar progression and two-bar hook.
  // Chords and melody use degrees of a natural minor scale, '-' denotes a rest.
  const songs = [
    [142,40,'05620365','4-74624-2-42645-'],
    [130,38,'00345064','0-2-4342-04-3-21'],
    [153,42,'06250536','4-47-986-642-421'],
    [122,37,'52603564','7-6-4-243-54-21-'],
    [146,43,'03560254','2-42-7574-2-4-31'],
    [134,39,'05043065','0-46-4-27-6-4-31'],
    [158,41,'06450346','777-647-4-642-10'],
    [162,38,'05340654','4-9724647-89-764']
  ];
  const scale = [0,2,3,5,7,8,10];
  const degree = i => scale[i%7] + 12*Math.floor(i/7);

  function playStep(t) {
    const [tempo,key,chords,hook] = songs[stage];
    const dt = 15/tempo;
    const bar = Math.floor(step/16), pos = step%16;
    const chord = +chords[bar%8];
    const value = (d,octave=0) => hz(key + degree(chord+d) + octave*12);
    const note = (wave,pitch,length,level,offset=0) => {
      tone(score,t+offset,wave,pitch,pitch,dt*length,level,true);
    };
    // Broken bassline and a syncopated kick leave room for the player's guns.
    if ([0,3,6,8,10,14].includes(pos)) {
      const freq = value(pos===6 || pos===14 ? 4 : 0, pos===10 ? 1 : 0);
      note('triangle',freq,1.8,.115);
      note('square',freq,1.2,.015);
    }
    if (pos===0 || pos===8 || pos===(stage%2?7:10)) {
      tone(score,t,'sine',148,39,.14,.17);
    }
    if (pos===4 || pos===12 || (pos===15 && bar%4===3)) {
      hiss(score,t,.17,.14,5200);
      tone(score,t,'triangle',215,107,.11,.08);
    }
    if (pos%4===2 || (stage>3 && pos%2)) hiss(score,t,.051,.035,6800,true);
    if (pos%2===1) {
      const arp = [0,2,4,7,4,2,7,4][(pos-1)/2];
      note('triangle',value(arp,1),.85,.043);
    }
    if (pos%2===0 && bar%8!==7) {
      const ch = hook[(step/2)%16];
      if (ch!=='-') {
        const d = +ch;
        const phrase = bar%8;
        const variation = phrase===6 ? 2 : phrase===5 ? 1 : 0;
        const n = hz(key + 12 + degree(d + variation));
        const duration = hook[(step/2+1)%16]==='-' ? 3.25 : 1.55;
        note(stage===3?'triangle':'square',n,duration,stage===3?.07:.030);
        note('triangle',n*2,duration*.8,.019);
        // A quiet dotted eighth echo answers the melody in the second half.
        if (bar>=8) note('triangle',n,1.5,.025,dt*3);
      }
    } else if (bar%8===7 && pos%2===0) {
      const n = value([7,4,2,0,2,4,7,9][pos/2],1);
      note('square',n,1.45,.026);
    }
    step=(step+1)%256;
    next+=dt;
  }

  function schedule() {
    if (!score || ctx.state !== 'running') return;
    // Keep audio time independent of the drawing cadence. Skip missed beats.
    if (next < ctx.currentTime) next=ctx.currentTime+.012;
    while (next < ctx.currentTime+.11) playStep(next);
  }
  function sync() {
    const shouldPlay = ctx && stage!==null && !paused && !muted;
    if (score && !shouldPlay) {
      clearInterval(timer);
      score.gain.setTargetAtTime(0,ctx.currentTime,.007);
      score=null;
    } else if (!score && shouldPlay) {
      score=ctx.createGain();
      score.connect(output);
      next=ctx.currentTime+.02;
      schedule();
      timer=setInterval(schedule,35);
    }
  }
  function music(index) {
    stage=null;
    sync();
    step=0;
    comboTone=0;
    lastCombo=-1;
    stage=Number.isInteger(index) && songs[index] ? index : null;
    sync();
  }
  function pause(value) {
    paused=!!value;
    sync();
  }

  function effect(name) {
    if (!ctx || muted || ctx.state==='closed') return;
    const t = ctx.currentTime+.005;
    const sweep = (wave,from,to,len,gain,delay=0) =>
      tone(output,t+delay,wave,from,to,len,gain);
    const burst = (len,gain,cutoff,delay=0) =>
      hiss(output,t+delay,len,gain,cutoff);
    const riff = (notes,beat,len,volume=.075) => {
      notes.forEach((key,i)=>{
        const pitch=hz(key);
        tone(output,t+i*beat,'square',pitch,pitch,len,volume,true);
      });
    };
    switch (name) {
      case 'nav': sweep('triangle',620,930,.06,.12); break;
      case 'ok': riff([67,74],.055,.082,.055); break;
      case 'shot':
        sweep('square',1140,255,.07,.040);
        sweep('triangle',320,100,.045,.055);
        break;
      case 'missile':
        sweep('sawtooth',185,840,.19,.055);
        burst(.19,.12,3200);
        break;
      case 'salvo':
        // Distinct ignition pulses, spaced like the tubes in a rocket rack.
        for(let i=0;i<3;i++) {
          burst(.16,.16,4200,i*.063);
          sweep('triangle',225+i*60,1090+i*80,.21,.115,i*.063);
        }
        break;
      case 'rocket':
        burst(.31,.24,3800);
        sweep('square',134,58,.21,.082);
        sweep('triangle',640,112,.38,.115,.045);
        break;
      case 'cluster':
        sweep('triangle',103,315,.22,.21);
        for(let i=0;i<5;i++) {
          sweep('square',635+i*85,138,.095,.044,i*.051+.09);
          burst(.09,.097,3800,i*.051+.09);
        }
        break;
      case 'pierce':
        sweep('triangle',422,1680,.09,.13);
        sweep('sawtooth',1370,114,.39,.083,.045);
        sweep('sine',728,119,.44,.17,.045);
        break;
      case 'napalm':
        sweep('sawtooth',88,44,.39,.084);
        burst(.59,.22,1700);
        for(let i=0;i<5;i++) burst(.13,.135,4600-i*430,i*.109);
        break;
      case 'combo':
        if (t-lastCombo < .095) break;
        comboTone = t-lastCombo < 2.8 ? Math.min(comboTone+1,4) : 0;
        lastCombo=t;
        const key = [67,71,74,76,79][comboTone];
        riff([key,key+7],.047,.082,.046);
        break;
      case 'explosion':
        if (t-lastBlast < .045) break;
        lastBlast=t;
        burst(.29,.27,4900);
        sweep('triangle',164,38,.22,.21);
        break;
      case 'hit':
        sweep('square',226,64,.28,.14);
        burst(.25,.33,3400);
        break;
      case 'bomb':
        sweep('triangle',850,32,.65,.25);
        sweep('sine',114,28,.94,.33);
        burst(.91,.42,10000);
        break;
      case 'pickup': riff([76,80,83,88],.055,.085,.055); break;
      case 'warning':
        for(let i=0;i<3;i++) sweep('square',460,870,.28,.11,i*.37);
        break;
      case 'laser':
        sweep('sawtooth',1260,100,.52,.11);
        sweep('triangle',510,44,.47,.19);
        break;
      case 'phase':
        burst(.38,.22,2750);
        riff([52,55,59,64],.082,.14,.075);
        break;
      case 'destroy':
        for(let j=0;j<4;j++) {
          burst(.69,.31,6900-j*1250,j*.14);
          sweep('sine',170-j*22,30,.63,.24,j*.14);
        }
        break;
      case 'win':
        riff([64,67,71,76,79,83,88],.085,.14);
        sweep('triangle',659,659,.81,.2,.55);
        break;
      case 'loss':
        riff([64,60,55,52],.13,.21,.062);
        sweep('triangle',165,83,.51,.19,.42);
        break;
    }
  }
  window.SkyAudio={unlock,mute,pause,music,effect};
})();
