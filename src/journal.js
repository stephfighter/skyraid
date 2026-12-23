// UI shared by the campaign log, version comparisons and recorded flights.
window.FlightDesk = ({show,panel,button,square,toast,home,startTest,play,save,missions,planes,weapons,levels,book})=>{
  const F=window.Flights;
  const {icon}=Art;
  const results={win:'Victoire',loss:'Défaite',retry:'Relancé',quit:'Abandon',interrupted:'Interrompu',timeout:'Limite'};
  const labels={hit:'Impact',kill:'Cible détruite',special:'Tir spécial',bomb:'Bombe',pickup:'Bonus',
    boss:'Arrivée du boss',phase:'Boss · phase 2',pause:'Pause',resume:'Reprise'};
  const devices={touch:'Tactile',keyboard:'Clavier',pad:'Manette',pointer:'Souris',auto:'Pilote auto'};
  const sources={bullet:'projectile',laser:'laser',collision:'collision',boss:'boss',
    star:'crédits',repair:'réparation',boost:'tir renforcé'};
  const stamp=r=>new Date(r.date).toLocaleString('fr-FR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  const number=n=>String(n).padStart(2,'0');
  const duration=t=>number(Math.floor(t/3600)) + ':' + number(Math.floor(t/60)%60);
  const who=r=>r.pilot==='auto'?'Auto':r.pilot==='qa'?'QA':r.mode==='test'?'Essai':'Campagne';
  const title=r=>r.scenario==='baseline'?'Sans spécial':r.version===F.classic?'Classique':weapons[r.weapon][0];
  const replayable=r=>r.inputs?.length&&F.supported(r.version);
  let rows=[],filter=0,page=0,pages=1,detail,comparison,settings,fromCompare=false;
  const filters=['Tous','Campagne','Essais','Auto'];
  const settingsFor=()=>({stage:Math.min(7,save.cleared),plane:save.plane,weapon:save.weapon,
    version:F.version,difficulty:save.difficulty});
  const summary=(r,i)=>`<button class="flightRow tile" data-action="details:${i}">
    <span class="flightId">M${number(r.stage+1)}<small>v${r.version}</small></span>
    <span>${planes[r.plane][1]}<small>${who(r)} · ${title(r)}</small></span>
    <span class="outcome ${r.result}">${results[r.result]}<small>${duration(r.ticks)} · ${r.hits} impacts</small></span>
    <span>${r.score.toLocaleString('fr-FR')} pts<small>${stamp(r)}</small></span>${icon('next')}</button>`;

  function log(reset=false,index=0) {
    if(reset) page=filter=0;
    fromCompare=false;
    const all=book.rows(), subset=all.filter(r=>[true,r.mode==='campaign',r.mode==='test'&&r.pilot!=='auto',r.pilot==='auto'][filter]);
    pages=Math.max(1,Math.ceil(subset.length/5));
    page=Math.max(0,Math.min(pages-1,page));
    rows=subset.slice(page*5,page*5+5);
    show('log',panel('Carnet de vol',`
      <div class="row ledgerHead">
        ${button('lab','Banc d’essai','plane')}
        ${button('filter',filters[filter]+' · '+subset.length,'list')}
        ${button('archive','Données','disk')}
      </div>
      ${rows.length?`<div class="logGrid">${rows.map(summary).join('')}</div>`:
        `<div class="emptyLog">${icon('list')}<h2>${book.enabled?'Aucun vol dans cette sélection':'Journal désactivé'}</h2>
          <p>${book.enabled?'Lance une mission ou compare les versions dans le banc d’essai.':'Réactive l’enregistrement dans Données pour conserver tes prochains vols.'}</p></div>`}
      <div class="row footnote"><span>${book.transient?'Stockage limité · export conseillé':book.enabled?'Journal local · 100 derniers vols':'Enregistrement désactivé'}</span>
        ${pages>1?`<div class="pageBtns">${square('older:-1','left','Page précédente')} ${page+1} / ${pages} ${square('older:1','next','Page suivante')}</div>`:''}</div>`),index);
  }

  function archive(clear=false) {
    const n=book.rows().length;
    show('archive',panel('Données',`<div class="archive">
      <h2>${n} vol${n===1?'':'s'} sur cet appareil</h2>
      ${clear?`<p>Effacer le carnet et toutes les relectures ? La sauvegarde de campagne sera conservée.</p>
        <div class="row links">${button('archive','Annuler')}${button('erase','Effacer')}</div>`:
        `<p>Les résultats, les équipements et les commandes de vol restent dans ce navigateur. Aucun envoi automatique. Les relectures les plus anciennes peuvent être retirées si la place manque.</p>
        <p>Le JSON contient les événements et les relectures. Le CSV résume les vols pour un tableur. L’export inclut toutes les versions et tous les filtres.</p>
        <div class="archiveActions">${button('json','Exporter JSON','disk')}${button('csv','Exporter CSV','disk')}
          ${button('import','Importer JSON','list')}${button('toggle',book.enabled?'Journal activé':'Journal désactivé',book.enabled?'check':'mute')}</div>
        ${book.transient?'<p class="gold">Stockage limité. Pense à exporter avant de fermer.</p>':''}
        <div class="links row">${button('clear','Effacer le carnet')}</div>`}
      </div>`));
  }
  function download(format,list) {
    if(!list.length) return toast('Aucun vol à exporter');
    const json=format==='json';
    const blob=new Blob([json?F.encode(list):F.csv(list)],{type:json?'application/json':'text/csv;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='skyraid-'+F.version+'-'+new Date().toISOString().slice(0,10)+'.'+format;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function upload() {
    if(!book.enabled) return toast('Active le journal avant l’import');
    const file=document.createElement('input');
    file.type='file';file.accept='application/json,.json';
    file.onchange=async()=>{
      if(!file.files.length) return;
      if(file.files[0].size>8000000) return toast('Fichier trop volumineux');
      try {
        const batch=F.parse(await file.files[0].text());
        const known=new Set(book.rows().map(r=>r.id));
        const count=known.size;
        for(const row of batch) {
          if(known.has(row.id)||known.size>=100) continue;
          book.put(row);known.add(row.id);
        }
        log(true);
        toast(known.size===count?'Doublons ou carnet plein':`${known.size-count} vol(s) ajouté(s) sur ${batch.length}`);
      } catch {toast('Journal Skyraid invalide');}
    };
    file.click();
  }

  function details(r=detail) {
    detail=r;
    const moments=r.events.filter(e=>e[1]!=='kill');
    const line=([t,name,label,hp])=>`<div><time>${duration(t)}</time>${labels[name]}${Object.hasOwn(sources,label)?' · '+sources[label]:''}<b>${hp} PV</b></div>`;
    const stats=[['Durée',duration(r.ticks)],['Score',r.score],['Cibles',r.kills],['Impacts',r.hits],
      ['PV restants',r.hp+'/'+r.maxHp],['Meilleure série',r.version===F.classic?'—':r.maxCombo],
      ['Salves',r.shots],['Spéciaux',r.specials],['Bombes',r.bombs],['Bonus',r.pickups],
      ['Crédits versés',r.credits],['Temps du boss',r.bossTick?duration(r.ticks-r.bossTick):'—']];
    show('details',panel('Rapport de vol',`
      <div class="row lead"><span>M${number(r.stage+1)} · ${missions[r.stage][0]}</span><span class="outcome ${r.result}">${results[r.result]} · v${r.version}</span></div>
      <div class="flightDetails">
        <p>${stamp(r)} · ${r.mode==='campaign'?'Campagne':'Essai'}${r.pilot==='qa'?' QA':''} · ${r.devices.map(d=>devices[d]).join(' + ')||'—'}</p>
        <p>${planes[r.plane][1]} · ${levels[r.difficulty]} · ${title(r)}</p>
        <div class="measurements">${stats.map(([l,v])=>`<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>
        <p>Canon ${r.gun} · Blindage ${r.armor} · Missiles ${r.missile} · Bombes ${r.bomb}</p>
      </div>
      <div class="row links">${replayable(r)?button('replay','Revoir','play'):''}${button('saveOne','JSON','disk')}</div>
      <div class="events"><h2>Chronologie</h2>
        ${moments.length?moments.map(line).join(''):'Aucun événement majeur'}</div>`));
  }
  function lab(index=0,reset=false) {
    if(reset||!settings) settings=settingsFor();
    const s=settings, old=s.version===F.classic;
    const field=(cmd,label,text)=>`<button class="tile labField" data-action="${cmd}"><small>${label}</small>
      <span>${text} ${icon('next')}</span></button>`;
    show('lab',panel('Banc d’essai',`
      <p class="lead">Vol libre · Toutes les missions, sans amélioration ni gain de campagne.</p>
      <div class="testImg"><canvas width="480" height="270"></canvas>
        <h2>${missions[s.stage][0]}</h2></div>
      <div class="labSetup">
        ${field('setStage','Mission',number(s.stage+1)+' / 08')}
        ${field('setPlane','Appareil',planes[s.plane][1])}
        ${field('setVersion','Moteur','v'+s.version)}
        ${!old?field('setWeapon','Arme',weapons[s.weapon][0])+field('setDifficulty','Difficulté',levels[s.difficulty]):''}
      </div>
      <div class="row links">${button('trial','Vol libre','play')}${button('compare','Comparer','list')}</div>
      <p class="compareHelp">Comparer lance trois vols automatiques en difficulté normale avec la même trajectoire prévue. La V1.0 utilise le moteur d’origine. La V1.1 est testée sans spécial, puis avec ${weapons[s.weapon][0]}.</p>`),index);
    const c=document.querySelector('.testImg canvas').getContext('2d');
    Scenery.draw(c,s.stage,2);
    Sprites.player(c,s.plane,106,138,1);
    Sprites.boss(c,s.stage,375,137,1);
  }
  function compare() {
    rows=comparison;
    fromCompare=true;
    show('compare',panel('Comparaison',`
      <p class="lead">M${number(settings.stage+1)} · ${missions[settings.stage][0]} · ${planes[settings.plane][1]} · Normal</p>
      <div class="logGrid">${rows.map(summary).join('')}</div>
      <p class="compareHelp">Compare la durée et les impacts. Le multiplicateur de la V1.1 change le calcul du score. Sélectionne un vol pour le revoir.</p>
      <div class="links row">${button('labReturn','Banc d’essai','plane')}${button('log','Carnet','list')}</div>`));
  }
  function handle(cmd,i,mode,index) {
    switch(cmd) {
      case 'log':log(true);break;
      case 'details':details(rows[i]);break;
      case 'replay':play(detail);break;
      case 'filter':filter=(filter+1)%filters.length;page=0;log(false,1);break;
      case 'older':page=(page+i+pages)%pages;log(false,i===1?-1:-2);break;
      case 'archive':archive();break;
      case 'toggle':book.toggle();archive();break;
      case 'clear':archive(true);break;
      case 'erase':book.clear();log(true);break;
      case 'json':case 'csv': download(cmd,book.rows());break;
      case 'saveOne':download('json',[detail]);break;
      case 'import':upload();break;
      case 'lab':lab(0,true);break;
      case 'labReturn':lab();break;
      case 'setStage':settings.stage=(settings.stage+1)%8;lab(index);break;
      case 'setPlane':settings.plane=(settings.plane+1)%3;lab(index);break;
      case 'setVersion':settings.version=settings.version===F.classic?F.version:F.classic;lab(index);break;
      case 'setWeapon':settings.weapon=(settings.weapon+1)%5;lab(index);break;
      case 'setDifficulty':settings.difficulty=(settings.difficulty+1)%3;lab(index);break;
      case 'trial':startTest({...settings,mode:'test'});break;
      case 'compare':
        comparison=F.benchmark(settings.stage,settings.plane,settings.weapon);
        comparison.forEach(book.put);
        compare();break;
      case 'back':
        if(mode==='log') home(4);
        else if(mode==='details'&&fromCompare) compare();
        else if(mode==='compare') lab();
        else if(['archive','lab','details'].includes(mode)) log();
        else return false;
        break;
      default:return false;
    }
    return true;
  }
  return {handle,details,lab,log};
};
