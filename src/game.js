(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const {icon, lettering} = Art;
  const game = $('#game'), ui = $('#screen'), tools = $('#tools');
  const stage = $('#stage'), ctx = $('#flight').getContext('2d',{alpha:false});
  const touch = matchMedia('(pointer:coarse)');
  const num = n=>String(n).padStart(2,'0');
  const points = n=>String(n).padStart(6,'0');
  const cr = n=>n.toLocaleString('fr-FR')+' CR';
  const missions = [
    ['Archipel d’Azur','Léviathan'],['Canyon rouge','Scorpion'],['Néo-Lumière','Spectre'],
    ['Col du Nord','Borée'],['Delta sauvage','Frelon'],['Mer d’orage','Nautilus'],
    ['Cœur de magma','Phénix'],['Orbite zéro','Némésis']
  ];
  const planes = [
    ['F-17','Albatros','Tir de précision',7,158],
    ['FX-3','Faucon','Tir en éventail',6,195],
    ['A-90','Bison','Double canon',10,130]
  ];
  const gear = [
    ['gun','Canon','Cadence et dégâts accrus',[600,1500,3000]],
    ['armor','Blindage','Deux points de vie en plus',[500,1200,2500]],
    ['missile','Missiles guidés','Missiles à tête chercheuse',[900,2000,3800]],
    ['bomb','Bombes','Une bombe de plus par vol',[400,900,1750]]
  ];

  const storageKey = 'skyraid.campaign.v1';
  const save = {plane:0,credits:1000,cleared:0,record:0,muted:false,gun:0,armor:0,missile:0,bomb:0};
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (data) {
      for (const k in save) {
        const max = {plane:2,cleared:8,credits:99999999,record:99999999}[k] ?? 3;
        if (Number.isInteger(data[k]) && data[k]>=0 && data[k]<=max) save[k]=data[k];
      }
      save.muted = data.muted===true;
    }
  } catch { /* Without storage the current session is still playable. */ }
  function persist() {
    try { localStorage.setItem(storageKey,JSON.stringify(save)); }
    catch { toast('Progression conservée pour cette session seulement'); }
  }

  let mode, selection, prevScreen, mission = Math.min(save.cleared,7), battle;
  let frames = 0, last = 0, noteTimer, drag, pulse = false;
  const keys = new Set();
  const audio = window.SkyAudio;
  const fx = name=>{ if (!save.muted) audio?.effect(name); };
  function toast(message) {
    clearTimeout(noteTimer);
    $('#message').textContent=message;
    noteTimer=setTimeout(()=>$('#message').textContent='',1900);
  }
  function button(action,label,image='',extra='') {
    return `<button type="button" class="pixel ${extra}" data-action="${action}">${image?icon(image):''}${label}</button>`;
  }
  function square(action,ico,title) {
    return `<button class="pixel square" data-action="${action}" title="${title}" aria-label="${title}">${icon(ico)}</button>`;
  }
  function renderTools() {
    const fs = document.fullscreenElement;
    tools.innerHTML = mode==='flight' ? square('pause','pause','Pause') :
      (mode==='home' ? '' : `<span class="wallet">${icon('coin')}${cr(save.credits)}</span>`)+
      square('volume',save.muted?'mute':'sound',save.muted?'Activer le son':'Couper le son') +
      (document.fullscreenEnabled?square('fullscreen',fs?'small':'full',fs?'Quitter le plein écran':'Plein écran'):'');
  }
  function show(next,html,index=0) {
    if (mode!==next) $('#message').textContent='';
    mode = game.dataset.mode = next;
    stage.hidden = !['flight','pause','report'].includes(next);
    ui.innerHTML=html;
    renderTools();
    $('#landscape').hidden=!stage.hidden;
    keys.clear();
    drag=null;
    pulse=false;
    selection=-1;
    select(index);
  }
  function choices() {return [...ui.querySelectorAll('button:not(:disabled):not(.back)')];}
  function select(index,beep=false) {
    const list=choices();
    if (!list.length) return;
    index=(index+list.length)%list.length;
    if (index===selection) return;
    list[selection]?.classList.remove('lit');
    selection=index;
    const target=list[index];
    target.classList.add('lit');
    if (beep) {
      if(beep==='keys') target.scrollIntoView({block:'nearest'});
      fx('nav');
    }
  }
  function home(index=0) {
    battle=null;
    prevScreen='home';
    show('home',`
      <div class="record">${icon('trophy')} RECORD <b>${points(save.record)}</b></div>
      <section class="home">
        <h1 class="brand" aria-label="Skyraid, Opération Azur">
          <canvas width="196" height="44" id="logo"></canvas>
          <div class="subtitle"><i class="wing"></i>${icon('star')}<b>OPÉRATION AZUR</b>${icon('star')}<i class="wing"></i></div>
        </h1>
        <nav class="menu" aria-label="Menu principal">
          ${button('missions','JOUER'+icon('next'),'play')}
          ${button('hangar','HANGAR'+icon('next'),'plane')}
          ${button('shop','BOUTIQUE'+icon('next'),'cart')}
          ${button('controls','COMMANDES'+icon('next'),'pad')}
        </nav>
      </section>
      <div class="hints"><kbd><i class="up">${icon('left')}</i></kbd><kbd><i class="down">${icon('left')}</i></kbd><span>Naviguer</span><kbd>Entrée</kbd><span>Valider</span></div>`,index);
    lettering($('#logo'));
  }
  function panel(title,content) {
    return `<div class="sub">
      <div class="bar">${button('back','Retour','left','back')}<h1>${title}</h1></div>
      <section class="board">${content}</section>
    </div>`;
  }
  function aircraft(i) {
    return `<canvas class="aircraft" data-plane="${i}" width="72" height="26" aria-label="${planes[i][1]}"></canvas>`;
  }
  function paintPlanes(t) {
    for (const canvas of ui.querySelectorAll('canvas[data-plane]')) {
      const c=canvas.getContext('2d');
      c.clearRect(0,0,72,26);
      Sprites.player(c,+canvas.dataset.plane,38,13,t);
    }
  }
  function map(index=mission) {
    prevScreen='home';
    show('missions',panel('Missions',`
      <div class="row lead"><span>Choisis ta mission</span><span class="gold">${save.cleared} / 8 terminées</span></div>
      <div class="missions">${missions.map(([name,boss],i)=>`
        <button class="tile" data-action="fly:${i}" ${i>save.cleared?'disabled':''}>
          <div class="scene">
            <canvas width="480" height="270"></canvas>
            <span class="tag">${num(i+1)}</span>
            ${i>save.cleared?icon('lock'):i<save.cleared?icon('check'):''}
          </div>
          <h2>${name}</h2><p>Boss · ${boss}</p>
        </button>`).join('')}</div>
      <div class="row links">${button('hangar',aircraft(save.plane)+planes[save.plane][1])}
        ${button('shop','Boutique','cart')}</div>`),index);
    for (const [i,c] of ui.querySelectorAll('.scene canvas').entries()) Scenery.draw(c.getContext('2d'),i,2);
    paintPlanes(0);
  }
  function hangar(index=save.plane) {
    show('hangar',panel('Hangar',`
      <p class="lead">Choisis ton appareil</p>
      <div class="planes">${planes.map(([id,name,weapon,hp,speed],i)=>`
        <button class="tile" data-action="equip:${i}" aria-pressed="${i===save.plane}">
          <div class="blueprint"><span>${id}</span>${aircraft(i)}</div>
          <div class="details"><h2>${name}</h2><p>${weapon}</p>
            <div class="stats"><span>Blindage</span> <b>${hp+save.armor*2} PV</b><span>Vitesse</span><b>${speed}</b></div>
            <div class="picked">${i===save.plane?icon('check')+' Sélectionné':'Sélectionner'}</div>
          </div>
        </button>`).join('')}</div>
      <div class="row links">${button('shop','Boutique','cart')}${button('missions','Missions','play')}</div>`),index);
    paintPlanes(0);
  }
  function shop(index=0) {
    show('shop',panel('Boutique',`
      <p class="lead">Améliorations permanentes pour les trois avions</p>
      <div class="items">${gear.map(([id,name,desc,prices],i)=>{
        const level=save[id], cost=prices[level];
        return `<button class="tile item" data-action="buy:${i}" ${level===3?'disabled':''}>
          ${icon(id)}
          <div><h2>${name}</h2><p>${desc}</p></div>
          <div class="lv" aria-label="Niveau ${level} sur 3">${[1,2,3].map(n=>`<i class="${level>=n?'yes':''}"></i>`).join('')}</div>
          <strong class="${cost>save.credits?'short':''}">${cost ? cr(cost) : 'MAX'}</strong>
        </button>`;
      }).join('')}</div>
      <div class="row links">${button('hangar','Hangar','plane')}${button('missions','Missions','play')}</div>`),index);
  }
  function controls() {
    show('controls',panel('Commandes',`
      <div class="manual">
        <div>
          <h2>Au clavier</h2>
          <p>Déplacement <kbd>Flèches / ZQSD</kbd></p>
          <p>Tir continu <kbd>Espace</kbd></p>
          <p>Bombe <kbd>X / Maj</kbd></p>
          <p>Pause <kbd>P / Échap</kbd></p>
        </div>
        <div>
          <h2>À la souris ou au doigt</h2>
          <p>Glisse pour piloter ton avion. Le tir est automatique tant que tu gardes le contact.</p>
          <p>Pour lancer une bombe, utilise le bouton en bas à droite ou le clic droit.</p>
        </div>
        <div>
          <h2>Bonus de vol</h2>
          <p><span class="red">+</span> Réparation · 2 PV</p>
          <p><span class="cyan">»</span> Tir renforcé · 9 s</p>
          <p><span class="gold">${icon('star')}</span> Prime · 100 CR</p>
        </div>
        <div>
          <h2>Objectif</h2>
          <p>Survis aux vagues puis détruis le boss pour ouvrir la mission suivante. Une bombe efface les tirs ennemis et te protège brièvement.</p>
        </div>
      </div>
      <div class="row links">${button('back','Compris','check')}</div>`));
  }
  function begin(i) {
    mission=i;
    delete game.dataset.control;
    battle = new Combat({...save,stage:i,sound:fx});
    frames=0;
    last=performance.now();
    $('#hud').innerHTML=`<div class="status">
      <div id="health"></div>
      <span class="stock">${icon('bomb')} <span id="bombs"></span></span>
      <span id="boost" class="cyan"></span>
      <span id="score"></span>
      <div id="distance"><div></div></div>
      <span id="target"></span>
    </div>`;
    resume();
    audio?.music(i);
    renderFlight();
  }
  function resume() {
    show('flight',`<button data-action="bomb" class="pixel square ordnance" title="Bombe" aria-label="Lancer une bombe">${icon('bomb')}</button>
      <div class="callSign">M${num(mission+1)} · ${missions[mission][0]}<span>${planes[save.plane][0]} ${planes[save.plane][1]}</span></div>
      <div class="swipe">Glisse pour piloter et tirer</div>`);
    audio?.pause(false);
    last=performance.now();
  }
  function pause() {
    if (mode!=='flight'||battle.end) return;
    audio?.pause(true);
    show('pause',`<div class="curtain"><section class="popup">
      <p class="gold">${num(mission+1)} · ${missions[mission][0]}</p><h1>Pause</h1>
      <p>${touch.matches?'Glisser pour tirer · Bouton bombe':'Espace pour tirer · X pour bombarder'}</p>
      ${button('resume','Reprendre','play')}
      ${button('restart','Recommencer')}
      ${button('quit','Quitter la mission')}
    </section></div>`);
  }
  function endFlight() {
    const win=battle.result==='win', latest=win&&save.cleared===mission;
    const gain=battle.credits+(latest?500:0);
    save.credits+=gain;
    if (latest) save.cleared++;
    const record = battle.score>save.record;
    save.record=Math.max(save.record,battle.score);
    persist();
    audio?.music(null);
    fx(win?'win':'loss');
    const final=win && mission===7;
    show('report',`<div class="curtain"><section class="popup">
      <p class="gold">${num(mission+1)} · ${missions[mission][0]}</p>
      <h1>${final?'Campagne terminée':win?'Mission réussie':'Mission échouée'}</h1>
      ${final?'<p>Les huit secteurs sont libres. Beau vol, pilote !</p>':''}
      <p class="scoreline">${record?'Nouveau record':'Score'} · ${points(battle.score)}</p>
      <p>${battle.kills} cibles détruites · <span class="gold">+${cr(gain)}</span></p>
      ${latest?'<p class="bonus">Prime de victoire de 500 CR incluse</p>':''}
      ${win&&!final?button('next','Mission suivante','play'):button('restart','Rejouer','play')}
      ${button('shop','Boutique','cart')}
      ${button('missions','Missions')}
    </section></div>`);
  }
  function renderFlight() {
    const b=battle;
    b.draw(ctx);
    const setText = (selector,s)=>{
      const el=$(selector);
      if (el.textContent!==s) el.textContent=s;
    };
    const hp=$('#health');
    if (hp.dataset.value!==String(b.hp)) {
      hp.dataset.value=b.hp;
      hp.classList.toggle('low',b.hp<3);
      hp.innerHTML=Array.from({length:b.maxHp},(_,i)=>`<i class="${i<b.hp?'yes':''}"></i>`).join('');
      hp.setAttribute('aria-label',`${b.hp} PV`);
    }
    setText('#bombs',String(b.bombs));
    setText('#score',points(b.score));
    setText('#boost',b.boost>0?'BOOST '+Math.ceil(b.boost)+'s':'');
    setText('#target',b.boss?missions[mission][1]:'M'+num(mission+1));
    $('#distance').classList.toggle('alert',!!b.boss);
    $('#distance div').style.transform=`scaleX(${b.boss?Math.max(0,b.boss.hp/b.boss.maxHp):b.progress})`;
    const title=b.t<2.1 ? num(mission+1)+' · '+missions[mission][0] :
      b.boss&&b.boss.age<1.6 ? 'ALERTE · '+missions[mission][1] : '';
    setText('#notice',title);
  }
  function navigate(action) {
    const [cmd,arg]=action.split(':'), i=+arg;
    if (mode==='report' && battle.result==='win' && ['missions','back','shop'].includes(cmd)) mission=Math.min(7,mission+1);
    if (cmd==='volume') {
      save.muted=!save.muted;
      audio?.mute(save.muted);
      persist();
      renderTools(); fx('ok');
      return;
    }
    if (cmd!=='bomb') fx('ok');
    switch (cmd) {
      case 'fullscreen':
        (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())
          .catch(()=>toast('Plein écran indisponible'));
        break;
      case 'back': {
        if (mode==='pause') {resume();break;}
        if (mode==='flight') {pause();break;}
        if (mode==='report') {map();break;}
        if (prevScreen==='missions'&&mode!=='missions') {map();break;}
        home(Math.max(0,['missions','hangar','shop','controls'].indexOf(mode)));break;
      }
      case 'missions':map();break;
      case 'hangar':
      case 'shop':
        if (mode==='report') prevScreen='missions';
        if (mode==='missions'||mode==='home') prevScreen=mode;
        if (cmd==='shop') shop();
        else hangar();
        break;
      case 'equip':
        save.plane=i;
        persist();hangar(i);
        break;
      case 'buy': {
        const [id,name,,costs]=gear[i], price=costs[save[id]];
        if (!price) break;
        if (price>save.credits) {fx('loss');toast(`Il manque ${cr(price-save.credits)}`);break;}
        save.credits-=price;save[id]++;persist();
        fx('pickup');shop(selection);
        toast(`${name} · Niveau ${save[id]}`);
        break;
      }
      case 'controls':controls();break;
      case 'fly':begin(i);break;
      case 'next':begin(mission+1);break;
      case 'restart':begin(mission);break;
      case 'pause':pause();break;
      case 'resume':resume();break;
      case 'quit':audio?.music(null);map();break;
      case 'bomb':pulse=true;break;
    }
  }

  function input() {
    const has=(...codes)=>codes.some(k=>keys.has(k));
    let x = has('ArrowRight','KeyD')-has('ArrowLeft','KeyA','KeyQ');
    let y = has('ArrowDown','KeyS')-has('ArrowUp','KeyW','KeyZ');
    if (drag) {
      x=(drag.x-battle.x)/6;
      y=(drag.y-battle.y)/6;
    }
    const bomb=pulse||has('KeyX','ShiftLeft','ShiftRight');
    pulse=false;
    return {x,y,fire:!!drag||has('Space','KeyC'),bomb};
  }
  function animate(now) {
    const elapsed = Math.min(.12,(now-last)/1000);
    last=now;
    if (mode==='flight') {
      frames+=elapsed;
      while (frames>=1/60) {
        battle.step(1/60,input());
        frames-=1/60;
      }
      renderFlight();
      if (battle.result) endFlight();
    } else if (mode==='hangar' || mode==='missions') paintPlanes(now/1000);
    requestAnimationFrame(animate);
  }
  function unlock() {
    audio?.unlock(save.muted);
  }
  window.addEventListener('keydown',e=>{
    if (e.altKey||e.ctrlKey||e.metaKey) return;
    const k=e.code;
    if (!e.repeat) unlock();
    if (k==='Escape' || k==='KeyP'&&(mode==='pause'||mode==='flight')) {
      if (!e.repeat && mode!=='home') navigate('back');
      return;
    }
    if (mode==='flight') {
      game.dataset.control='keyboard';
      if (!e.repeat && (k==='KeyX'||k.startsWith('Shift'))) pulse=true;
      if (k!=='Tab') {e.preventDefault(); keys.add(k);}
      return;
    }
    if (e.repeat && (k==='Enter'||k==='Space')) {e.preventDefault();return;}
    if (k==='Enter'||k==='Space') {
      e.preventDefault();
      (document.activeElement?.matches('button:focus-visible')?document.activeElement:choices()[selection])?.click();
    } else if (k.startsWith('Arrow')) {
      e.preventDefault();document.activeElement.blur();
      const direction=k==='ArrowLeft'||k==='ArrowUp'?-1:1;
      const vertical=k==='ArrowUp'||k==='ArrowDown';
      const cols=mode==='missions' ? (matchMedia('(max-aspect-ratio:1/1)').matches?2:4) : 1;
      const proposed=selection+direction*(vertical?cols:1);
      const n=choices().length;
      select(proposed>=n||proposed<0?selection+direction:proposed,'keys');
    }
  });
  document.addEventListener('focusin',e=>{
    const i=choices().indexOf(e.target);
    if(i>=0) select(i);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();});
  document.addEventListener('fullscreenchange',renderTools);
  game.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if (!btn||btn.disabled||btn.dataset.action==='bomb'&&e.detail) return;
    btn.blur();navigate(btn.dataset.action);
  });
  ui.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||mode==='flight') return;
    const i=choices().indexOf(e.target.closest('button'));
    if (i>=0 && i!==selection) select(i,true);
  });
  game.addEventListener('contextmenu',e=>{if(mode==='flight') e.preventDefault();});
  game.addEventListener('pointerdown',e=>{
    unlock();
    if(mode!=='flight') return;
    if(e.target.closest('.ordnance')) { pulse=true;return; }
    if(e.target.closest('button')) return;
    game.dataset.control='pointer';
    if(e.button===2) {pulse=true;return;}
    if(drag) return;
    game.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:battle.x,y:battle.y,px:e.clientX,py:e.clientY};
  });
  game.addEventListener('mousedown',e=>{
    if(mode==='flight'&&e.button===2&&drag) pulse=true;
  });
  game.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId) return;
    const scale=480/stage.getBoundingClientRect().width*(e.pointerType==='touch'?1.5:1);
    drag.x=Math.max(20,Math.min(457,drag.x+(e.clientX-drag.px)*scale));
    drag.y=Math.max(34,Math.min(259,drag.y+(e.clientY-drag.py)*scale));
    drag.px=e.clientX;drag.py=e.clientY;
  });
  for (const evt of ['pointerup','pointercancel','lostpointercapture']) game.addEventListener(evt,e=>{
    if(drag?.id===e.pointerId) drag=null;
  });
  home();
  Scenery.preload();
  requestAnimationFrame(animate);
})();
