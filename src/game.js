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

  const weapons = [
    ['Salve guidée','Quatre missiles se répartissent les cibles.',3.4],
    ['Air-sol','Trois roquettes plongent et explosent à l’impact.',3],
    ['Fragmentation','Un obus libère onze fragments en éventail.',4.2],
    ['Laser','Un rayon traverse les lignes ennemies.',4.8],
    ['Napalm','Une zone en feu persiste pendant deux secondes.',4]
  ];
  const levels=['Facile','Normal','Expert'];
  const storageKey = 'skyraid.campaign.v1.2';
  const save = {plane:0,credits:1000,cleared:0,record:0,muted:false,gun:0,armor:0,missile:0,bomb:0,
    difficulty:1,weapon:0};
  let storage;
  try {
    storage=window.localStorage;
    const data = JSON.parse(storage.getItem(storageKey)??storage.getItem('skyraid.campaign.v1.1')
      ??storage.getItem('skyraid.campaign.v1'));
    if (data) {
      for (const k in save) {
        const max = {plane:2,cleared:8,credits:99999999,record:99999999,difficulty:2,weapon:4}[k] ?? 3;
        if (Number.isInteger(data[k]) && data[k]>=0 && data[k]<=max) save[k]=data[k];
      }
      save.muted = data.muted===true;
    }
  } catch { /* Without storage the current session is still playable. */ }
  function persist() {
    try { localStorage.setItem(storageKey,JSON.stringify(save)); }
    catch { toast('Progression conservée pour cette session seulement'); }
  }

  const book=Flights.journal(storage);
  const params=new URLSearchParams(location.search);
  const desk=FlightDesk({show,panel,button,square,toast,home,startTest:options=>launch(options),
    play:row=>launch(row,true),save,missions,planes,weapons,levels,book});
  let mode, selection, prevScreen, mission = Math.min(save.cleared,7), battle,armoryFrom;
  let session,profile,replay=false,replaySpeed=1,specialPulse=false,specialPointer=null;
  let pad={};
  let frames = 0, last = 0, noteTimer, drag, pulse = false;
  const keys = new Set();
  const audio = window.SkyAudio;
  const fx = (name,x,kind)=>audio.effect(name,{
    plane:battle?.plane, x:x??battle?.x, hp:battle?.hp, boost:battle?.boost>0, kind
  });
  audio.mute(save.muted);
  function setMute(value) {
    save.muted=value;
    audio.mute(value);
    persist();
    renderTools();
  }
  function mixer() {
    unlock();
    SkyMixer.open({audio,muted:save.muted,onMute:setMute,onClose:()=>keys.clear()});
  }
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
      (['missions','hangar','shop','arsenal','report'].includes(mode) ? `<span class="wallet">${icon('coin')}${cr(save.credits)}</span>`:'')+
      (mode==='pause'?'':square('mixer','mixer','Réglages audio · M'))+
      square('volume',save.muted?'mute':'sound',save.muted?'Activer le son':'Couper le son') +
      (document.fullscreenEnabled?square('fullscreen',fs?'small':'full',fs?'Quitter le plein écran':'Plein écran'):'');
  }
  function show(next,html,index=0) {
    if (mode!==next) $('#message').textContent='';
    mode = game.dataset.mode = next;
    stage.hidden = !['flight','pause','report'].includes(next);
    if (stage.hidden) audio.music('hangar');
    ui.innerHTML=html;
    renderTools();
    $('#landscape').hidden=!stage.hidden;
    keys.clear();
    drag=null;
    pulse=false;
    specialPulse=false;
    specialPointer=null;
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
    battle=session=profile=null;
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
      <div class="journalLink">${button('log','Carnet de vol','list')}<span>v${Flights.version}</span></div>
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
      <div class="row links loadout">${button('hangar',aircraft(save.plane)+planes[save.plane][1])}
        ${button('arsenal',weapons[save.weapon][0],'special')}
        ${button('difficulty',levels[save.difficulty],'level')}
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
            <div class="stats"><span>Blindage</span> <b>${hp+save.armor*2+(save.difficulty===0?3:0)} PV</b><span>Vitesse</span><b>${speed}</b></div>
            <div class="picked">${i===save.plane?icon('check')+' Sélectionné':'Sélectionner'}</div>
          </div>
        </button>`).join('')}</div>
      <div class="row links loadout">${button('arsenal',weapons[save.weapon][0],'special')}${button('shop','Boutique','cart')}${button('missions','Missions','play')}</div>`),index);
    paintPlanes(0);
  }
  function arsenal() {
    show('arsenal',panel('Arsenal',`
      <p class="lead">Arme secondaire · Maintiens C ou le bouton éclair pour répéter le tir.</p>
      <div class="items">${weapons.map(([name,desc,delay],i)=>`
        <button class="tile item weapon" data-action="arm:${i}" aria-pressed="${i===save.weapon}">
          <canvas width="48" height="22"></canvas>
          <div><h2>${name} ${i===save.weapon?icon('check'):''}</h2><p>${desc}</p></div>
          <strong>${delay.toLocaleString('fr-FR')} s</strong>
        </button>`).join('')}</div>
        <p class="armHint">Recharge automatique · Les bombes restent disponibles séparément.</p>`),save.weapon);
    ui.querySelectorAll('.weapon canvas').forEach((el,i)=>Art.weapon(el,i));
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
          <p>Arme secondaire <kbd>C</kbd></p>
          <p>Bombe <kbd>X / Maj</kbd></p>
          <p>Pause <kbd>P / Échap</kbd></p>
        </div>
        <div>
          <h2>À la souris ou au doigt</h2>
          <p>Glisse pour piloter ton avion. Le tir est automatique tant que tu gardes le contact.</p>
          <p>Éclair ou clic central pour l’arme secondaire. Bouton bombe ou clic droit pour détruire les projectiles.</p>
        </div>
        <div>
          <h2>Manette</h2>
          <p>Stick gauche ou croix pour piloter. A ou RT pour tirer, X ou RB pour le tir spécial, B pour la bombe.</p>
          <p>Start pour la pause. A valide et B revient en arrière dans les menus.</p>
        </div>
        <div>
          <h2>Combos et bonus</h2>
          <p>Enchaîne les cibles à moins de 4 s d’intervalle sans te faire toucher. Tous les 4 ennemis, le multiplicateur monte, jusqu’à ×5.</p>
          <p><span class="red">+</span>2 PV · <span class="cyan">»</span>Tir renforcé · <span class="gold">${icon('star')}</span>100 CR</p>
        </div>
      </div>
      <div class="row links">${button('back','Compris','check')}</div>`));
  }
  function begin(i) {
    mission=i;
    launch({...save,stage:i,version:Flights.version,mode:'campaign'});
  }
  function launch(options,watch=false) {
    replay=watch;
    replaySpeed=1;
    profile=options;
    const pilot=params.get('qa')==='1'?'qa':'human';
    session=replay?Flights.playback(profile,fx):Flights.create({...options,pilot},fx,book.enabled);
    battle=session.game;
    frames=0;
    delete game.dataset.control;
    $('#hud').innerHTML=`<div class="status">
      <div id="health"></div>
      <span class="stock">${icon('bomb')} <span id="bombs"></span></span>
      ${classic()?'':`<div class="reload">${icon('special')} <span id="ready"></span></div>
        <span id="combo"></span>`}
      <span id="score"></span>
      <div id="distance"><div></div></div>
      <span id="target"></span>
    </div><span id="boost" class="cyan"></span>`;
    audio.music(battle.stage);
    resume();
    renderFlight();
    checkpoint();
  }
  function classic() {return profile.version===Flights.classic;}
  function checkpoint(result='interrupted',credits=0) {
    if(!replay && session && book.enabled) book.put(session.snapshot(result,credits));
  }
  function resume() {
    if(mode==='pause'&&!replay) session.event('resume');
    const badge=replay?'RELECTURE':profile.mode==='test'?'ESSAI':'';
    const plane=planes[battle.plane];
    show('flight',`
      ${replay?button('speed','Vitesse ×'+replaySpeed,'next','rate'):
        `<button data-action="bomb" class="pixel square ordnance" title="Bombe" aria-label="Lancer une bombe">${icon('bomb')}</button>
        ${classic()?'':`<button data-action="special" class="pixel square ordnance secondary" title="Arme secondaire" aria-label="Tir spécial">${icon('special')}</button>`}
        <div class="swipe">Glisse pour piloter et tirer</div>`}
      ${badge?`<span class="flightLabel">${badge} · v${profile.version}</span>`:''}
      <div class="callSign">M${num(battle.stage+1)} · ${missions[battle.stage][0]}<span>${plane[0]} ${plane[1]}</span></div>`);
    audio?.pause(false);
    last=performance.now();
  }
  function pause() {
    if(mode!=='flight'||battle.end) return;
    if(!replay) {session.event('pause');checkpoint();}
    audio?.pause(true);
    const help=pad.connected?'A tir · X spécial · B bombe':touch.matches?'Glisser pour tirer · Éclair · Bombe':'Espace pour tirer · C spécial · X bombe';
    show('pause',`<div class="curtain"><section class="popup">
      <p class="gold">${num(battle.stage+1)} · ${missions[battle.stage][0]}</p><h1>Pause</h1>
      <p>${replay?'Relecture · ×'+replaySpeed:classic()?'Version classique · Tir et bombe':help}</p>
      ${button('resume','Reprendre','play')}
      ${button('restart','Recommencer')}
      ${button('mixer','Réglages audio','mixer')}
      ${button('quit',replay?'Quitter la relecture':'Quitter la mission')}
    </section></div>`);
  }
  function stopReplay(check=false) {
    const matches=battle.score===profile.score && battle.kills===profile.kills && battle.hp===profile.hp
      && Math.round(battle.t*60)===profile.ticks;
    desk.details(profile);
    if(check) toast(matches?'Fin de la relecture':'Le résultat diffère du journal');
  }
  function endFlight() {
    const test=profile.mode==='test';
    const win=battle.result==='win', latest=!test&&win&&save.cleared===mission;
    const gain=test?0:battle.credits+(latest?500:0);
    const record = !test&&battle.score>save.record;
    if(!test) {
      save.credits+=gain;
      if(latest) save.cleared++;
      save.record=Math.max(save.record,battle.score);
      persist();
    }
    checkpoint(battle.result,gain);
    audio.music(win?'win':'loss');
    const final=!test&&win&&mission===7;
    show('report',`<div class="curtain"><section class="popup">
      <p class="gold">${num(battle.stage+1)} · ${missions[battle.stage][0]} · v${profile.version}</p>
      <h1>${final?'Campagne terminée':win?'Mission réussie':'Mission échouée'}</h1>
      ${final?'<p>Les huit secteurs sont libres. Beau vol, pilote !</p>':''}
      <p class="scoreline">${record?'Nouveau record':'Score'} · ${points(battle.score)}</p>
      <p>${battle.kills} cibles détruites${classic()?'':' · Meilleure série '+battle.maxCombo}</p>
      <p class="gold">${test?'Essai sans gain':'+ '+cr(gain)}${latest?' · Prime de 500 CR incluse':''}</p>
      ${!test&&win&&!final?button('next','Mission suivante','play'):button('restart','Rejouer','play')}
      ${!test?button('shop','Boutique','cart'):''}
      ${button(test?'labReturn':'missions',test?'Banc d’essai':'Missions')}
      ${book.enabled?button('log','Carnet de vol','list'):''}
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
    if(hp.dataset.value!==String(b.hp)) {
      hp.dataset.value=b.hp;
      hp.classList.toggle('low',b.hp<3);
      hp.innerHTML=Array.from({length:b.maxHp},(_,i)=>`<i class="${i<b.hp?'yes':''}"></i>`).join('');
      hp.setAttribute('aria-label',`${b.hp} PV`);
    }
    setText('#bombs',String(b.bombs));
    setText('#score',points(b.score));
    if(!classic()){
      const ready=b.specialCooldown===0;
      setText('#ready',ready?(pad.connected?'X':touch.matches?'OK':'C'):b.specialCooldown.toFixed(1)+'s');
      $('.reload').classList.toggle('charging',!ready);
      $('.secondary')?.classList.toggle('charging',!ready);
      setText('#combo',b.combo>=2?`${b.combo} ×${b.multiplier}`:'');
      $('#combo').style.setProperty('--time',(b.comboTime/4*100)+'%');
    }
    setText('#boost',b.boost>0?'BOOST '+Math.ceil(b.boost)+'s':'');
    setText('#target',b.boss?missions[b.stage][1]:'M'+num(b.stage+1));
    $('#distance').classList.toggle('alert',!!b.boss);
    $('#distance div').style.transform=`scaleX(${b.boss?Math.max(0,b.boss.hp/b.boss.maxHp):b.progress})`;
    const title=b.t<2.1 ? num(b.stage+1)+' · '+missions[b.stage][0] :
      b.boss&&b.boss.age<1.6 ? 'ALERTE · '+missions[b.stage][1] : '';
    setText('#notice',title);
  }
  function navigate(action) {
    const [cmd,arg]=action.split(':'), i=+arg;
    if (mode==='report' && profile.mode!=='test' && battle.result==='win' && ['missions','back','shop','log'].includes(cmd)) mission=Math.min(7,mission+1);
    if (cmd==='volume') {
      setMute(!save.muted);
      fx('ok');
      return;
    }
    if (cmd==='mixer') {mixer();return;}
    if (!['bomb','special'].includes(cmd)) fx('ok');
    if(desk.handle(cmd,i,mode,selection)) return;
    switch (cmd) {
      case 'fullscreen':
        (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())
          .catch(()=>toast('Plein écran indisponible'));
        break;
      case 'back': {
        if (mode==='arsenal') {armoryFrom==='hangar'?hangar():map();break;}
        if (mode==='pause') {resume();break;}
        if (mode==='flight') {pause();break;}
        if (mode==='report') {profile.mode==='test'?desk.lab():map();break;}
        if (prevScreen==='missions'&&mode!=='missions') {map();break;}
        home(Math.max(0,['missions','hangar','shop','controls'].indexOf(mode)));break;
      }
      case 'arsenal':armoryFrom=mode;arsenal();break;
      case 'arm':
        save.weapon=i;persist();
        armoryFrom==='hangar'?hangar():map();
        break;
      case 'difficulty':
        save.difficulty=(save.difficulty+1)%3;persist();map(selection);
        toast(['Facile · 3 PV de plus','Normal · Rythme classique','Expert · Salves renforcées'][save.difficulty]);
        break;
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
        if (price>save.credits) {fx('refused');toast(`Il manque ${cr(price-save.credits)}`);break;}
        save.credits-=price;save[id]++;persist();
        fx('pickup');shop(selection);
        toast(`${name} · Niveau ${save[id]}`);
        break;
      }
      case 'controls':controls();break;
      case 'fly':begin(i);break;
      case 'next':begin(mission+1);break;
      case 'restart':
        if(mode==='pause') checkpoint('retry');
        launch(profile,replay);
        break;
      case 'pause':pause();break;
      case 'resume':resume();break;
      case 'quit':
        if(replay) {stopReplay();break;}
        checkpoint('quit');
        profile.mode==='test'?desk.lab():map();
        break;
      case 'speed':
        replaySpeed=replaySpeed===4?1:replaySpeed*2;
        $('.rate').innerHTML=icon('next')+'Vitesse ×'+replaySpeed;
        break;
      case 'bomb':pulse=true;break;
      case 'special':specialPulse=true;break;
    }
  }

  function input() {
    const has=(...codes)=>codes.some(k=>keys.has(k));
    let x = has('ArrowRight','KeyD')-has('ArrowLeft','KeyA','KeyQ');
    let y = has('ArrowDown','KeyS')-has('ArrowUp','KeyW','KeyZ');
    if(!x&&!y&&pad.connected) {x=pad.x;y=pad.y;}
    if (drag) {
      x=(drag.x-battle.x)/6;
      y=(drag.y-battle.y)/6;
    }
    const bomb=pulse||has('KeyX','ShiftLeft','ShiftRight');
    const special=specialPulse||specialPointer!==null||has('KeyC')||pad.special;
    pulse=specialPulse=false;
    return {x,y,fire:!!drag||has('Space')||pad.fire,bomb,special};
  }
  function moveChoice(direction,vertical) {
    document.activeElement?.blur();
    const cols=mode==='missions' ? (matchMedia('(max-aspect-ratio:1/1)').matches?2:4) : 1;
    const proposed=selection+direction*(vertical?cols:1);
    const n=choices().length;
    select(proposed>=n||proposed<0?selection+direction:proposed,'keys');
  }
  function pollPad() {
    pad=SkyPad.read(mode==='flight');
    for(const action of pad.actions) {
      if(action==='connect') {toast('Manette connectée');continue;}
      if(action==='disconnect') {pause();toast('Manette déconnectée');continue;}
      unlock();
      if(SkyMixer.active()) {SkyMixer.command(action);continue;}
      if(action==='pause') {
        if(mode==='flight'||mode==='pause') navigate('back');
        else mixer();
      } else if(action==='back') {
        if(mode!=='home') navigate('back');
      } else if(action==='confirm') choices()[selection]?.click();
      else moveChoice(['up','left'].includes(action)?-1:1,['up','down'].includes(action));
    }
    if(mode==='flight'&&!replay&&pad.connected&&(pad.x||pad.y||pad.fire||pad.bomb||pad.special)) {
      session.device('pad');
      if(game.dataset.control!=='pad') {game.dataset.control='pad';unlock();}
      pulse||=pad.bomb;
      specialPulse||=pad.special;
    }
  }
  function animate(now) {
    pollPad();
    const elapsed = Math.max(0,Math.min(.12,(now-last)/1000));
    last=now;
    if (mode==='flight') {
      frames+=elapsed*replaySpeed;
      while (frames>=1/60) {
        frames-=1/60;
        if(replay) {
          if(!session.step()) {stopReplay(true);break;}
        } else {
          session.step(input());
          if(session.row.ticks%300===0) checkpoint();
          if(battle.result) break;
        }
      }
      if(mode==='flight') {
        renderFlight();
        if(battle.result&&!replay) endFlight();
      }
    } else if (mode==='hangar' || mode==='missions') paintPlanes(now/1000);
    requestAnimationFrame(animate);
  }
  function unlock() {
    audio?.unlock(save.muted);
  }
  window.addEventListener('keydown',e=>{
    if (SkyMixer.active()||e.target.closest?.('.skyMixer')||e.altKey||e.ctrlKey||e.metaKey) return;
    const k=e.code;
    if (!e.repeat) unlock();
    if (k==='KeyM'&&mode!=='flight') {
      if (!e.repeat) mixer();
      return;
    }
    if (k==='Escape' || k==='KeyP'&&(mode==='pause'||mode==='flight')) {
      if (!e.repeat && mode!=='home') navigate('back');
      return;
    }
    if (mode==='flight') {
      if (replay) {
        if(!e.repeat&&k==='Space') {e.preventDefault();navigate('speed');}
        return;
      }
      game.dataset.control='keyboard';
      if(k.startsWith('Arrow')||['KeyA','KeyW','KeyQ','KeyZ','KeyS','KeyD','KeyX','KeyC','ShiftLeft','ShiftRight','Space'].includes(k)) session.device('keyboard');
      if (!e.repeat && (k==='KeyX'||k.startsWith('Shift'))) pulse=true;
      if (!e.repeat && k==='KeyC') specialPulse=true;
      if (k!=='Tab') {e.preventDefault(); keys.add(k);}
      return;
    }
    if (e.repeat && (k==='Enter'||k==='Space')) {e.preventDefault();return;}
    if (k==='Enter'||k==='Space') {
      e.preventDefault();
      (document.activeElement?.matches('button:focus-visible')?document.activeElement:choices()[selection])?.click();
    } else if (k.startsWith('Arrow')) {
      e.preventDefault();
      moveChoice(k==='ArrowLeft'||k==='ArrowUp'?-1:1,k==='ArrowUp'||k==='ArrowDown');
    }
  });
  document.addEventListener('focusin',e=>{
    const i=choices().indexOf(e.target);
    if(i>=0) select(i);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',pause);
  window.addEventListener('pagehide',()=>{if(mode==='flight'||mode==='pause') checkpoint();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();});
  document.addEventListener('fullscreenchange',renderTools);
  game.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if (!btn||btn.disabled||btn.classList.contains('ordnance')&&e.detail) return;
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
    if(mode!=='flight'||replay) return;
    if(e.target.closest('.ordnance')||!e.target.closest('button')) session.device(e.pointerType==='touch'?'touch':'pointer');
    if(e.target.closest('.secondary')||e.button===1) {
      e.preventDefault();specialPulse=true;specialPointer=e.pointerId;
      if(!drag||drag.id!==e.pointerId) game.setPointerCapture(e.pointerId);
      return;
    }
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
    if(mode==='flight'&&e.button===1&&drag) {e.preventDefault();specialPulse=true;}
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
    if(specialPointer===e.pointerId) specialPointer=null;
  });
  if(params.get('test')==='1') desk.lab(0,true);
  else if(params.get('journal')==='1') desk.log();
  else home();
  Scenery.preload();
  requestAnimationFrame(animate);
})();
