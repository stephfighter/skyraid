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
