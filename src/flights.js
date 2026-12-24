// Input, simulation and telemetry all use the same fixed 60 Hz clock.
// The recorder never sees a browser event, a key name or an absolute pointer position.
window.Flights = (() => {
  'use strict';
  const version='1.2.0', classic='1.0.0', schema='skyraid.flights/1';
  const prefix='skyraid.flight.', optOut='skyraid.logging.off';
  const maxTicks=60*60*20, maxRows=100;
  const levels=['stage','plane','difficulty','weapon','gun','armor','missile','bomb'];
  const counters=['ticks','hp','maxHp','kills','score','earned','credits','hits','shots','specials',
    'bombs','pickups','maxCombo','pauses','bossTick','phaseTick','bossHp','bossMaxHp'];
  const events=['hit','kill','pickup','bomb','special','boss','phase','pause','resume'];
  const states=['interrupted','win','loss','quit','retry','timeout'];
  const devices=['keyboard','pointer','touch','pad','auto'];
  const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]??0]));
  const id=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
  // The audio update preserves the 1.1 simulation and input format.
  const supported=v=>v===version||v==='1.1.0'||v===classic;
  const norm=(x,y)=>{
    const d=Math.max(1,Math.hypot(x,y));
    return [Math.round(127*x/d),Math.round(127*y/d)];
  };

  function create(options={}, sound=()=>{}, recording=true) {
    const config=pick({difficulty:1,...options},levels);
    if(options.version===classic) {config.difficulty=1;config.weapon=0;}
    const old=options.version===classic;
    const row={...config,...pick({},counters),id:id(),version:old?classic:version,
      date:new Date().toISOString(),mode:options.mode||'campaign',pilot:options.pilot||'human',
      scenario:options.scenario||'manual',result:'interrupted',devices:[],events:[],inputs:[]};
    function event(name,detail={}) {
      if(!recording) return;
      if(name==='shot') {row.shots++; return;}
      if(!events.includes(name)) return;
      if(name==='hit') row.hits++;
      if(name==='bomb') row.bombs++;
      if(name==='special') row.specials++;
      if(name==='pickup') row.pickups++;
      if(name==='pause') row.pauses++;
      if(name==='boss') row.bossTick=row.ticks;
      if(name==='phase') row.phaseTick=row.ticks;
      const label=detail.source??detail.kind??detail.type??detail.weapon??'';
      if(row.events.length<1024) row.events.push([row.ticks,name,String(label),game.hp]);
    }
    function audio(name,x,kind) {
      // The unmodified 1.0 simulation only exposed audio cues.
      if(old) {
        if(name==='warning') event('boss');
        if(['shot','hit','bomb','phase','pickup'].includes(name)) event(name);
      }
      sound(name,x,kind);
    }
    const Engine=old?window.ClassicCombat:window.Combat;
    const game=new Engine({...config,event,sound:audio});
    function step(input) {
      if(game.result) return;
      const [x,y]=norm(input.x||0,input.y||0);
      const flags=(input.fire?1:0)|(input.bomb?2:0)|(!old&&input.special?4:0);
      if(recording && row.inputs) {
        const last=row.inputs.at(-1);
        if(row.ticks>=maxTicks) row.inputs=null;
        else if(last&&last[1]===x&&last[2]===y&&last[3]===flags) last[0]++;
        else row.inputs.push([1,x,y,flags]);
      }
      row.ticks++;
      const kills=game.kills;
      apply(game,x,y,flags);
      if(old) for(let k=kills;k<game.kills;k++) event('kill');
    }
    function device(type) {
      if(recording&&devices.includes(type)&&!row.devices.includes(type)) row.devices.push(type);
    }
    function snapshot(result='interrupted',credits=0) {
      Object.assign(row,pick(game,['hp','maxHp','kills','score','maxCombo']),{
        bossHp:Math.max(0,Math.ceil(game.boss?.hp||0)),bossMaxHp:game.boss?.maxHp||0,
        result,credits,earned:game.credits
      });
      return row;
    }
    return {game,row,step,event,device,snapshot};
  }

  function apply(game,x,y,flags) {
    game.step(1/60,{x:x/127,y:y/127,fire:!!(flags&1),bomb:!!(flags&2),special:!!(flags&4)});
  }
  function playback(row,sound) {
    if(!row.inputs?.length||!supported(row.version)) throw Error('Relecture indisponible');
    const {game}=create(row,sound,false);
    let cursor=0, frame=0;
    return {game,step(){
      const run=row.inputs[cursor];
      if(!run||game.result) return false;
      apply(game,run[1],run[2],run[3]);
      if(++frame===run[0]) {frame=0;cursor++;}
      return cursor<row.inputs.length&&!game.result;
    }};
  }

  // This open-loop pilot makes the same decisions at a given tick on either engine.
  function benchmark(stage,plane,weapon=0) {
    const runs=[];
    const leg=Math.round(1000/[158,195,130][plane])*6;
    for(const [v,armed] of [[classic,false],[version,false],[version,true]]) {
      const session=create({stage,plane,weapon:armed?weapon:0,version:v,difficulty:1,
        mode:'test',pilot:'auto',scenario:armed?'armed':'baseline'});
      session.device('auto');
      for(let f=0;f<60*180&&!session.game.result;f++){
        const y=Math.floor((f+leg)/(2*leg))%2?1:-1;
        session.step({fire:true,y,special:armed});
      }
      runs.push(session.snapshot(session.game.result||'timeout'));
    }
    return runs;
  }

  // Import only the typed game fields. No executable data or campaign state is loaded.
  function validate(r) {
    const check=ok=>{if(!ok) throw Error('Journal invalide');};
    const int=(n,max,min=0)=>Number.isInteger(n)&&n>=min&&n<=max;
    check(r && typeof r.id==='string' && /^[a-z0-9][a-z0-9-]{4,41}$/.test(r.id));
    check(typeof r.version==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(r.version));
    check(typeof r.date==='string' && new Date(r.date).toISOString()===r.date);
    check(states.includes(r.result)&&['test','campaign'].includes(r.mode));
    check(['auto','human','qa'].includes(r.pilot)&&['baseline','armed','manual'].includes(r.scenario));
    check(levels.every((k,i)=>int(r[k],[7,2,2,4,3,3,3,3][i])));
    check(counters.every(k=>int(r[k],1e9)));
    check(r.hp<=r.maxHp && r.maxHp<=64 && r.bossHp<=r.bossMaxHp);
    check(r.bossTick<=r.ticks && r.phaseTick<=r.ticks &&
      (!r.phaseTick||(r.bossTick && r.bossTick<=r.phaseTick)));
    check(Array.isArray(r.devices)&&r.devices.length<=devices.length&&r.devices.every(d=>devices.includes(d)));
    check(Array.isArray(r.events)&&r.events.length<=1024&&r.events.every(e=>
      Array.isArray(e)&&e.length===4&&int(e[0],r.ticks)&&events.includes(e[1])&&
      typeof e[2]==='string'&&/^[a-zA-Z0-9_-]{0,20}$/.test(e[2])&&int(e[3],64)));
    if(r.inputs!==null) {
      check(Array.isArray(r.inputs)&&r.inputs.length<=maxTicks&&r.ticks<=maxTicks);
      let ticks=0;
      for(const run of r.inputs) {
        check(Array.isArray(run)&&run.length===4&&int(run[0],maxTicks,1)&&
          int(run[1],127,-127)&&int(run[2],127,-127)&&int(run[3],7));
        ticks+=run[0];
      }
      check(ticks===r.ticks);
    }
    return {...pick(r,['id','version','date','pilot','mode','result','scenario','devices','events',
      ...levels,...counters]),inputs:r.inputs};
  }
  function parse(text) {
    const doc=JSON.parse(text);
    if(doc?.schema!==schema||!Array.isArray(doc.flights)||doc.flights.length>maxRows) throw Error('Format non reconnu');
    const rows=doc.flights.map(validate);
    if(new Set(rows.map(r=>r.id)).size!==rows.length) throw Error('Identifiant en double');
    return rows;
  }
  const encode=rows=>JSON.stringify({schema,flights:rows});
  function csv(rows) {
    const keys=['id','version','date','pilot','mode','scenario','result',...levels,...counters,'devices'];
    return '\uFEFF'+[keys.join(';'),...rows.map(r=>keys.map(k=>k==='devices'?r.devices.join('+'):r[k]).join(';'))].join('\r\n');
  }

  // One entry per flight keeps checkpoints cheap. A page reload leaves the most
  // recent checkpoint as an interrupted flight without mislabeling a loss.
  function journal(storage) {
    let enabled=true, transient=false;
    const memory=new Map();
    try {
      if(!storage) throw Error();
      enabled=storage.getItem(optOut)!=='1';
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(!key.startsWith(prefix)) continue;
        try {
          const obj=JSON.parse(storage.getItem(key));
          const row=validate(obj);
          if(key===prefix+row.id) memory.set(row.id,row);
        } catch { /* Missing or incompatible flight. */ }
      }
    } catch {transient=true;}
    const rows=()=>[...memory.values()].sort((a,b)=>b.date.localeCompare(a.date));
    function store(row) {
      if(!storage) {transient=true;return;}
      try {storage.setItem(prefix+row.id,JSON.stringify(row));}
      catch {
        // Prefer a complete report to a replay if the origin quota is low.
        try { storage.setItem(prefix+row.id,JSON.stringify({...row,inputs:null}));transient=true; }
        catch {transient=true;}
      }
    }
    function remove(row) {
      memory.delete(row.id);
      try { storage?.removeItem(prefix+row.id); }catch {transient=true;}
    }
    function put(row) {
      if(!enabled) return;
      memory.set(row.id,row);
      let bytes=0;
      rows().forEach((r,i)=>{
        if(i>=maxRows) {remove(r);return;}
        bytes+=r.inputs?.length*32||0;
        if(bytes>2200000&&r.inputs) { r.inputs=null;store(r); }
      });
      if(memory.has(row.id)) store(row);
    }
    function toggle() {
      enabled=!enabled;
      try {storage?.setItem(optOut,enabled?'0':'1');}catch {transient=true;}
    }
    return {put,rows,toggle,clear:()=>rows().forEach(remove),get enabled(){return enabled;},
      get transient(){return transient;}};
  }
  return {version,classic,supported,create,playback,benchmark,journal,parse,encode,csv};
})();
