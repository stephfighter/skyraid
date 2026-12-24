'use strict';
// No DOM, network, clock mocks or third-party packages are needed.
const assert = require('node:assert/strict');
global.window = {};
require('../src/versions/combat-1.0.0.js');
require('../src/combat.js');
require('../src/flights.js');
const {Flights: F} = window;

// Match the string encoding and key enumeration of localStorage.
class Storage {
  constructor() { this.data=new Map(); }
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  setItem(k,v) { this.data.set(k,String(v)); }
  getItem(k) { return this.data.get(k) ?? null; }
  removeItem(k) { this.data.delete(k); }
}

function replay(row) {
  const playback=F.playback(row);
  let count=0;
  do { count++; } while (playback.step());
  assert.equal(count,row.ticks);
  const g=playback.game;
  assert.equal(Math.round(g.t*60),row.ticks);
  assert.equal(playback.step(),false);
  assert.equal(Math.round(g.t*60),row.ticks);
  assert.equal(g.score,row.score);
  assert.equal(g.hp,row.hp);
  assert.equal(g.kills,row.kills);
  assert.equal(g.credits,row.earned);
  if (row.result==='win'||row.result==='loss') assert.equal(g.result,row.result);
  return g;
}

const store=new Storage();
const campaign='skyraid.campaign.v1';
store.setItem(campaign,'{"credits":1137}');
const book=F.journal(store);
assert.equal(book.enabled,true);
assert.equal(book.transient,false);

// Incomplete flights are recorded separately from defeats. A new checkpoint
// replaces the old one for the same flight, even when the outcome changes.
const session=F.create({stage:2,plane:1,difficulty:2,weapon:3,armor:1,gun:2,bomb:1});
session.device('keyboard');
session.device('keyboard');
session.device('touch');
session.device('not a device');
for(let i=0;i<36;i++) session.step({x:1,y:-1,fire:true,special:true});
session.event('pause');
book.put(session.snapshot());
const [checkpoint]=F.journal(store).rows();
assert.equal(checkpoint.result,'interrupted');
assert.equal(checkpoint.ticks,36);
assert.equal(checkpoint.pauses,1);
assert.deepEqual(checkpoint.devices,['keyboard','touch']);
assert.deepEqual(checkpoint.inputs,[[36,90,-90,5]]);
assert.equal(checkpoint.specials,1);
assert.equal(checkpoint.events.at(-1)[1],'pause');
const saved=replay(checkpoint);
assert.equal(saved.x,session.game.x);
assert.equal(saved.y,session.game.y);
session.event('resume');
session.step({bomb:true});
for(let i=0;i<96;i++) session.step({x:Math.sin(i/11),y:Math.cos(i/17),fire:true});
book.put(session.snapshot('quit'));
const restored=F.journal(store).rows();
assert.equal(restored.length,1);
const [flight]=restored;
assert.equal(flight.id,checkpoint.id);
assert.equal(flight.result,'quit');
assert.equal(flight.bombs,1);
assert.equal(flight.ticks,133);
const [imported]=F.parse(F.encode(restored));
assert.deepEqual(imported,flight);
const resumed=replay(imported);
assert.equal(resumed.x,session.game.x);
assert.equal(resumed.y,session.game.y);

// Recorded with the 1.1.0 build. Keep the original result as an independent
// reference for the 1.2 engine, including a special, bomb and analog movement.
const [previous]=F.parse(JSON.stringify({schema:'skyraid.flights/1',flights:[{
  id:'qa-pad-110',version:'1.1.0',date:'2026-01-01T00:00:00.000Z',
  pilot:'qa',mode:'campaign',result:'quit',scenario:'manual',devices:['pad'],
  events:[[1,'special','0',7],[1,'bomb','',7],[62,'kill','1',7],[64,'kill','0',7],[72,'pause','',7]],
  stage:1,plane:0,difficulty:1,weapon:0,gun:0,armor:0,missile:1,bomb:0,
  ticks:72,hp:7,maxHp:7,kills:2,score:250,earned:25,credits:0,hits:0,shots:9,
  specials:1,bombs:1,pickups:0,maxCombo:2,pauses:1,bossTick:0,phaseTick:0,bossHp:0,bossMaxHp:0,
  inputs:[[1,52,-99,7],[71,52,-99,5]]
}]}));
assert.equal(replay(previous).maxCombo,previous.maxCombo);
assert.equal(previous.version,'1.1.0');
assert.equal(flight.version,'1.2.0');

// CSV is a summary. JSON retains the exact input stream and timeline.
const [header,data]=F.csv(restored).slice(1).split('\r\n').map(line=>line.split(';'));
assert.equal(header.length,data.length);
const csv=Object.fromEntries(header.map((k,i)=>[k,data[i]]));
assert.equal(csv.version,F.version);
assert.equal(csv.devices,'keyboard+touch');
assert.equal(csv.ticks,'133');
assert.ok(!('inputs' in csv || 'events' in csv));

// None of the imported fields can inject HTML or override saved campaign data.
const [safe]=F.parse(F.encode([{...flight,save:{credits:9999},html:'<script>'}]));
assert.deepEqual(safe,flight);
assert.throws(()=>F.parse('bad-json'));
assert.throws(()=>F.parse('{"schema":"other","flights":[]}'));
assert.throws(()=>F.parse(F.encode(Array(101).fill(flight))));
for(const invalid of [
  {id:'<tag>'},{version:'v1.0'}, {date:'unknown'}, {mode:'custom'}, {pilot:'person'},
  {result:'running'}, {scenario:'<script>'}, {stage:8}, {plane:-1}, {weapon:5},
  {score:1.5}, {hits:-1}, {devices:['<svg>']}, {events:[[0,'other','',3]]},
  {events:[[999,'hit','bullet',2]]}, {events:[[1,'hit','<img>',2]]},
  {inputs:[[flight.ticks-1,0,0,0]]}, {inputs:[[flight.ticks,128,0,0]]},
  {inputs:[[flight.ticks,0,0,8]]}, {inputs:[[0,0,0,0],...flight.inputs]}
]) assert.throws(()=>F.parse(F.encode([{...flight,...invalid}])), JSON.stringify(invalid));
assert.throws(()=>F.playback({...flight,version:'9.0.0'}));
assert.throws(()=>F.playback({...flight,inputs:null}));

// Disabling collection must suppress inputs, actions and writes. The setting
// survives reload, and clearing the log cannot erase unrelated save data.
book.toggle();
assert.equal(F.journal(store).enabled,false);
const privateRun=F.create({stage:0,difficulty:1},undefined,book.enabled);
privateRun.device('pad');
privateRun.step({fire:true,special:true,bomb:true});
privateRun.event('pause');
book.put(privateRun.snapshot());
assert.deepEqual(privateRun.row.inputs,[]);
assert.deepEqual(privateRun.row.events,[]);
assert.deepEqual(privateRun.row.devices,[]);
assert.equal(privateRun.row.shots,0);
assert.deepEqual(F.journal(store).rows(),restored);
book.clear();
assert.equal(F.journal(store).rows().length,0);
assert.equal(F.journal(store).enabled,false);
assert.equal(store.getItem(campaign),'{"credits":1137}');

// In-memory export must still work when persistence is denied or quota is low.
for (const backend of [null, {getItem(){throw Error('blocked');}}]) {
  const memory=F.journal(backend);
  assert.equal(memory.transient,true);
  memory.put(flight);
  assert.deepEqual(F.parse(F.encode(memory.rows())),restored);
  memory.clear();
  assert.equal(memory.rows().length,0);
}
const limited=new Storage();
limited.setItem=(key,value)=>{
  if(JSON.parse(value).inputs) throw Error('quota');
  limited.data.set(key,value);
};
const fallback=F.journal(limited);
fallback.put(flight);
assert.equal(fallback.transient,true);
assert.deepEqual(F.journal(limited).rows(),[{...flight,inputs:null}]);
assert.deepEqual(fallback.rows(),[flight]);

const bounded=new Storage();
const history=F.journal(bounded);
for(let n=0;n<103;n++) {
  history.put({...flight,id:'entry-'+n,date:new Date(1000*n).toISOString()});
}
assert.equal(bounded.length,100);
const last=F.journal(bounded).rows();
assert.equal(last.length,100);
assert.equal(last[0].id,'entry-102');
assert.equal(last.at(-1).id,'entry-3');

// Compare every deterministic field, ignoring only the run ID and start time.
const stable=({id,date,...metrics})=>metrics;
const runs=F.parse(F.encode(F.benchmark(0,0,3)));
assert.deepEqual(runs.map(stable), F.benchmark(0,0,3).map(stable));
assert.equal(new Set(runs.map(r=>r.id)).size,3);
assert.deepEqual(runs.map(r=>r.version),[F.classic,F.version,F.version]);
assert.deepEqual(runs.map(r=>r.scenario),['baseline','baseline','armed']);
assert.equal(runs[0].specials+runs[1].specials,0);
assert.ok(runs[2].specials>0);
for(const row of runs) {
  assert.equal(row.pilot,'auto');
  assert.equal(row.mode,'test');
  assert.equal(row.credits,0);
  assert.equal(row.difficulty,1);
  assert.ok(row.shots>0);
  assert.equal(row.hits,row.events.filter(e=>e[1]==='hit').length);
  replay(row);
}
console.log('OK: checkpoints, JSON/CSV, validation, opt-out, storage limits and both replay engines.');
