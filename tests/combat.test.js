'use strict';
// Run with node tests/combat.test.js. No canvas is needed by the simulation.
const assert = require('node:assert/strict');
global.window = {};
require('../src/combat.js');
const { Combat } = window;

const dt = 1 / 60;

function runUntilEnd(game, pilot) {
  for (let tick = 0; tick < 180 / dt && !game.result; tick++) {
    game.step(dt, pilot(game, tick));
    assert.ok(game.hp >= 0 && game.hp <= game.maxHp);
    assert.ok(game.progress >= 0 && game.progress <= 1);
  }
  assert.ok(game.result, 'Flight timed out');
  const endTime = game.t;
  game.step(dt, { fire: true, bomb: true });
  assert.equal(game.t, endTime, 'Finished flights should stop updating');
}

// Diagonal movement is normalized. A held key must not spend multiple bombs.
{
  const game = new Combat({ armor: 1, bomb: 1 });
  const { x, y } = game;
  game.step(dt, { x: 1, y: -1, fire: true });
  assert.ok(Math.abs(Math.hypot(game.x - x, game.y - y) - game.speed * dt) < 1e-8);
  assert.equal(game.shots.length, 1);
  assert.equal(game.maxHp, 9);
  game.fan({ x: x + 80, y }, 3, .3, 80);
  game.step(dt, { bomb: true });
  assert.equal(game.bullets.length, 0);
  assert.ok(game.invul > 0);
  for (let i = 0; i < 60; i++) game.step(dt, { bomb: true });
  assert.equal(game.bombs, 2);
  game.step(dt, {});
  game.step(dt, { bomb: true });
  assert.equal(game.bombs, 1);
}

// Check all three supply types and the HP cap.
{
  const game = new Combat();
  game.hit();
  for (const kind of ['repair', 'star', 'boost']) {
    game.items.push({ x: game.x, y: game.y, kind, age: 0 });
  }
  game.step(dt, {});
  assert.equal(game.hp, game.maxHp);
  assert.equal(game.credits, 100);
  assert.equal(game.boost, 9);
  assert.equal(game.items.length, 0);
}

const idle = new Combat();
runUntilEnd(idle, () => ({}));
assert.equal(idle.result, 'loss');
assert.equal(idle.hp, 0);

// Repeatable inputs only. No time skips, injected kills or scripted boss damage.
for (let stage = 0; stage < 8; stage++) {
  const events = [];
  const level = Math.floor(stage / 2);
  const game = new Combat({
    stage, plane: stage % 3, gun: level, armor: level, missile: level,
    sound: name => {
      if (['warning', 'phase', 'destroy'].includes(name)) events.push(name);
    }
  });
  let input;
  runUntilEnd(game, (g, tick) => {
    if (tick % 8 === 0) {
      const target = 135 + 91 * Math.sin(g.t * 1.35 + 4);
      input = { fire: true, y: Math.min(1, Math.max(-1, (target - g.y) / 20)) };
    }
    return input;
  });
  assert.equal(game.result, 'win', 'Mission ' + (stage + 1));
  assert.equal(game.progress, 1);
  assert.equal(game.boss.hp, 0);
  assert.equal(game.boss.phase, 1);
  assert.deepEqual(events, ['warning', 'phase', 'destroy']);
  assert.ok(game.kills > 0 && game.credits > 0 && game.score > 0);
}
console.log('OK: controls, pickups, defeat and eight two-phase boss victories.');

// Each secondary can independently damage a target, then repeat when charged.
// Test a ship-class target low in the scene for the air-to-ground rockets.
for (let weapon = 0; weapon < 5; weapon++) {
  const launches = [];
  const g = new Combat({ weapon, event: (name, detail) => {
    if (name === 'special') launches.push(detail.weapon);
  } });
  g.nextWave = Infinity;
  g.spawn(3, 247, weapon === 1 ? 184 : 145);
  const target = g.enemies[0];
  target.speed = 0;
  target.timer = Infinity;
  target.hp = target.maxHp = 100;
  g.step(dt, { special: true });
  assert.equal(g.specialCooldown, g.specialDelay);
  for (let i = 1; i < Math.round(g.specialDelay / dt); i++) g.step(dt, { special: true });
  assert.deepEqual(launches, [weapon]);
  assert.ok(target.hp < 100, 'Secondary ' + weapon + ' must inflict damage');
  assert.equal(g.bombs, 2);
  g.step(dt, { special: true });
  assert.deepEqual(launches, [weapon, weapon]);
}

// Destroying a formation with one bomb gives one kill per unit. The multiplier
// applies to scores only and maxCombo survives both expiry and taking damage.
{
  const events = [];
  const g = new Combat({ plane: 1, missile: 1, event: (name, detail) => events.push({ name, detail }) });
  g.nextWave = Infinity;
  for (let i = 0; i < 16; i++) g.spawn(0, 130 + i * 18, 80);
  g.step(dt, { fire: true, bomb: true });
  assert.equal(g.combo, 16);
  assert.equal(g.maxCombo, 16);
  assert.equal(g.multiplier, 5);
  assert.equal(g.score, 4400);
  assert.equal(g.credits, 160);
  assert.equal(events.filter(e => e.name === 'kill').length, 16);
  for (const kind of ['shot', 'missile', 'bomb'])
    assert.equal(events.filter(e => e.name === kind).length, 1);
  for (let i = 0; i < 240; i++) g.step(dt, {});
  assert.equal(g.comboTime, 0);
  assert.equal(g.combo, 0);
  assert.equal(g.multiplier, 1);
  g.spawn(0, 200, 80);
  g.destroy(g.enemies[0]);
  g.hit('bullet');
  assert.equal(g.combo, 0);
  assert.equal(g.maxCombo, 16);
  assert.equal(g.damageTaken, 1);
  assert.deepEqual(events.at(-1), { name: 'hit', detail: { source: 'bullet', hp: 5 } });
  g.hp = 1;
  assert.equal(g.damageLevel, 2);
  g.items.push({ kind: 'repair', x: g.x, y: g.y, age: 0 });
  g.step(dt, {});
  assert.equal(g.damageLevel, 1);
  assert.deepEqual(events.at(-1), { name: 'pickup', detail: { kind: 'repair' } });
}

{
  const [easy, normal, expert] = [0, 1, 2].map(difficulty => {
    const g = new Combat({ difficulty });
    g.spawn(1, 250, 145);
    g.fan(g.enemies[0], 1, 0, 100, 0);
    return g;
  });
  assert.equal(easy.maxHp, normal.maxHp + 3);
  assert.ok(easy.enemies[0].hp < normal.enemies[0].hp && normal.enemies[0].hp < expert.enemies[0].hp);
  assert.ok(easy.bullets[0].dx < normal.bullets[0].dx && normal.bullets[0].dx < expert.bullets[0].dx);
}

// Replaying a normal mission without secondaries should reproduce 1.0.0
// exactly except for scoring, telemetry and visual effects.
require('../src/versions/combat-1.0.0.js');
{
  const events = [];
  const g = new Combat({ event: (name, detail) => events.push({ name, detail }) });
  const classic = new window.ClassicCombat();
  let input;
  runUntilEnd(g, (game, tick) => {
    if (tick % 8 === 0) {
      const dy = (135 + 91 * Math.sin(game.t * 1.35 + 4) - game.y) / 20;
      input = { fire: true, y: Math.min(1, Math.max(-1, dy)) };
    }
    classic.step(dt, input);
    return input;
  });
  assert.equal(g.result, 'win');
  for (const key of ['t', 'result', 'hp', 'credits', 'kills'])
    assert.equal(g[key], classic[key], key + ' diverged from 1.0.0');
  assert.ok(g.score > classic.score);
  assert.equal(events.filter(e => e.name === 'kill').length, g.kills);
  assert.equal(events.filter(e => e.name === 'hit').length, g.damageTaken);
  assert.deepEqual(events.filter(e => ['boss', 'phase'].includes(e.name)).map(e => e.name), ['boss', 'phase']);
  assert.deepEqual(events.filter(e => e.name === 'kill').at(-1).detail, { type: 'boss' });
}
console.log('OK: all secondaries, event counts, combo, damage, difficulty and 1.0.0 replay.');
