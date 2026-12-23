#!/usr/bin/env node
'use strict';
// Run the game's own fixed-tick benchmark with the original and current engines.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');

global.window = {};
require('../src/versions/combat-1.0.0.js');
require('../src/combat.js');
require('../src/flights.js');
const {Flights} = window;
const planes = ['Albatros', 'Faucon', 'Bison'];
const weapons = ['Salve guidée', 'Air-sol', 'Fragmentation', 'Laser', 'Napalm'];

function options() {
  const {values} = parseArgs({options: {
    plane: {type:'string'}, weapon: {type:'string'}, out: {type:'string'},
    help: {type:'boolean', short:'h'}
  }});
  if (values.help) {
    console.log(`node scripts/compare.cjs [--plane 0..2] [--weapon 0..4] [--out chemin/préfixe]
Les 8 missions sont essayées avec 3 configurations chacune.
Sans options, les avions et armes alternent à chaque mission.
  --plane     0 Albatros, 1 Faucon, 2 Bison
  --weapon    0 Salve guidée, 1 Air-sol, 2 Fragmentation, 3 Laser, 4 Napalm
  --out       Préfixe des fichiers .json et .csv à réécrire
              Par défaut, Skyraid-essais dans le dossier parent du dépôt.`);
    return null;
  }
  function index(key, list) {
    const n = values[key];
    if (n === undefined) return;
    if (!/^\d$/.test(n) || Number(n) >= list.length)
      throw Error(`Utilise --${key} avec un nombre de 0 à ${list.length-1}.`);
    return Number(n);
  }
  const out = values.out === undefined ? path.resolve(__dirname, '../../Skyraid-essais') : path.resolve(values.out);
  if (!values.out?.trim() && values.out !== undefined) throw Error('Précise un préfixe après --out.');
  return {plane: index('plane', planes), weapon: index('weapon', weapons), out};
}

// Check the serialized input stream, including its last tick. playback.step()
// applies the final tick before returning false. Scores differ across versions.
function verify(row) {
  const replay = Flights.playback(row);
  while (replay.step()) { /* drain the stream */ }
  const g = replay.game;
  const actual = {
    ticks: Math.round(g.t * 60), result: g.result || 'timeout', hp: g.hp, maxHp: g.maxHp,
    score: g.score, kills: g.kills, earned: g.credits, maxCombo: g.maxCombo ?? 0,
    bossHp: Math.max(0, Math.ceil(g.boss?.hp || 0)), bossMaxHp: g.boss?.maxHp || 0
  };
  for (const [field, value] of Object.entries(actual)) {
    assert.equal(value, row[field],
      `Mission ${row.stage+1} · ${row.version} · ${row.scenario} · ${field}`);
  }
}

function report(rows) {
  const signed = n => (n > 0 ? '+' : '') + n;
  const outcome = row => ({win:'Victoire', loss:'Défaite', timeout:'Limite'})[row.result];
  const table = [];
  for (let i=0; i<rows.length; i+=3) {
    const [classic, base, armed] = rows.slice(i, i+3);
    table.push({
      Mission: classic.stage+1, Avion: planes[base.plane], Arme: weapons[armed.weapon],
      [Flights.classic]: outcome(classic),
      [Flights.version]: outcome(base),
      'Avec arme': outcome(armed), 'Δ impacts reçus': signed(armed.hits-base.hits),
      'Δ score': signed(armed.score-base.score)
    });
  }
  console.log('Pilotage automatique · difficulté normale · aucun achat · armes secondaires comparées à version égale');
  console.table(table);
  for (let i=0; i<3; i++) {
    const group = rows.filter((_, n) => n%3 === i);
    const wins = group.filter(r => r.result === 'win').length;
    const total = field => group.reduce((sum,r) => sum+r[field], 0);
    const label = i === 2 ? 'avec arme secondaire' : 'sans arme secondaire';
    console.log(`${group[0].version} ${label} · ${wins}/${group.length} victoires · ${total('hits')} impacts reçus · ${total('score')} points`);
  }
  console.log('Le score de la version actuelle inclut les multiplicateurs de combo.');
  console.log(`${rows.length} relectures vérifiées. Importe le JSON dans le journal du jeu et ouvre le CSV dans un tableur.`);
}

function main() {
  const opts = options();
  if (!opts) return;
  const runs = [];
  for (let stage=0; stage<8; stage++) {
    runs.push(...Flights.benchmark(stage, opts.plane ?? stage % planes.length,
      opts.weapon ?? stage % weapons.length));
  }
  const json = Flights.encode(runs);
  const rows = Flights.parse(json);
  assert.equal(rows.length, 24);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  rows.forEach(verify);

  // No files are touched until all rows pass import and replay checks.
  fs.mkdirSync(path.dirname(opts.out), {recursive: true});
  fs.writeFileSync(opts.out+'.json', json);
  fs.writeFileSync(opts.out+'.csv', Flights.csv(rows));
  report(rows);
  console.log(opts.out+'.json');
  console.log(opts.out+'.csv');
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
