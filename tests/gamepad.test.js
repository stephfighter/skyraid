'use strict';
// Run with node tests/gamepad.test.js. No physical gamepad is required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let now = 0, focused = true, polls = 0;
const events = {};
const on = (name, action) => { events[name] = action; };
const document = {hidden: false, hasFocus: () => focused, addEventListener: on};
const navigator = {};
const window = {addEventListener: on};
vm.runInNewContext(fs.readFileSync(require.resolve('../src/gamepad.js'), 'utf8'),
  {window, navigator, document, performance: {now: () => now}});
const {read} = window.SkyPad;
const blank = {connected: false, x: 0, y: 0, fire: false, bomb: false, special: false, actions: []};
const idle = {...blank, connected: true};
function expect(flight, result = {}, defaults = idle) {
  // Convert the cross-realm action array to the local realm before comparing.
  const actual = read(flight);
  assert.deepEqual({...actual, actions: [...actual.actions]}, {...defaults, ...result});
}

expect(false, {}, blank);
navigator.getGamepads = () => { throw new Error('Blocked by permissions policy'); };
expect(true, {}, blank);

const buttons = Array.from({length: 17}, () => ({pressed: false, value: 0}));
const pad = {connected: true, axes: [0, 0], buttons};
Object.defineProperty(pad, 'id', {get() { throw new Error('Unexpected gamepad ID access'); }});
const slots = [null, {connected: false}, pad, null];
navigator.getGamepads = () => { polls++; return slots; };
expect(false, {actions: ['connect']});
expect(false);

// Analog movement is continuous past the dead zone and diagonals are capped.
pad.axes = [.12, -.08];
expect(true);
pad.axes = [.6, 0];
assert.ok(Math.abs(read(true).x - .5) < 1e-10);
pad.axes = [1, -1];
const diagonal = read(true);
assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-10);
assert.ok(diagonal.x > 0 && diagonal.y < 0);
buttons[14].pressed = true;
expect(true, {x: -1});
buttons[14].pressed = false;
pad.axes = [NaN, Infinity];
expect(true);
pad.axes = [0, 0];

// Fire and special are held, B is a pulse, Start wins over simultaneous input.
buttons[0].pressed = buttons[1].pressed = buttons[2].pressed = true;
expect(true, {fire: true, special: true, bomb: true});
expect(true, {fire: true, special: true});
buttons[9].pressed = true;
expect(true, {actions: ['pause']});
now += 1500;
expect(false);
buttons[9].pressed = false;
expect(false);
buttons[9].pressed = true;
expect(false, {actions: ['pause']});
expect(true, {fire: true, special: true});
for (const b of buttons) b.pressed = false;
expect(true);
buttons[7].value = .7;
buttons[5].pressed = true;
expect(true, {fire: true, special: true});
expect(false);
buttons[7].value = 0;
buttons[5].pressed = false;

// Repeated confirmation, accidental return and bomb use across screens.
buttons[0].pressed = true;
expect(false, {actions: ['confirm']});
now += 5000;
expect(false);
expect(true, {fire: true});
expect(false);
buttons[0].pressed = false;
buttons[1].pressed = true;
expect(false, {actions: ['back']});
expect(false);
expect(true);
buttons[1].pressed = false;
expect(true);

// Movement held on displaying a report is ignored until it changes.
buttons[12].pressed = true;
expect(true, {y: -1});
expect(false);
now += 1000;
expect(false);
buttons[12].pressed = false;
expect(false);
for (const [i, name] of [[12,'up'], [13,'down'], [14,'left'], [15,'right']]) {
  buttons[i].pressed = true;
  expect(false, {actions: [name]});
  now += 399;
  expect(false);
  now++;
  expect(false, {actions: [name]});
  now += 179;
  expect(false);
  now++;
  expect(false, {actions: [name]});
  buttons[i].pressed = false;
  expect(false);
}

pad.axes = [.95, -.7];
expect(false, {actions: ['right']});
pad.axes = [.7, -.71];
expect(false);
pad.axes = [.53, 0];
expect(false);
pad.axes = [.8, 0];
expect(false);
pad.axes = [-.95, 0];
expect(false, {actions: ['left']});
pad.axes = [0, 0];
expect(false);

// Hidden tabs cannot consume input. Buttons held on return are not fresh taps.
const calls = polls;
focused = false;
buttons[0].pressed = buttons[1].pressed = buttons[9].pressed = true;
expect(true);
focused = true;
document.hidden = true;
expect(false);
assert.equal(polls, calls);
document.hidden = false;
expect(false);
expect(false);
for (const b of buttons) b.pressed = false;
expect(false);
events.blur(); // No animation frames were delivered while away.
buttons[0].pressed = true;
expect(false);
expect(false);
buttons[0].pressed = false;
expect(false);

// A sparse set of devices, hot unplug, reconnection, and a policy change.
slots[0] = {axes: [0, 0], buttons: [], connected: true};
buttons[0].pressed = true;
expect(true, {fire: true});
slots[0] = null;
pad.connected = false;
expect(true, {actions: ['disconnect']}, blank);
expect(false, {}, blank);
pad.connected = true;
buttons[0].pressed = false;
expect(false, {actions: ['connect']});
navigator.getGamepads = () => { throw new Error('Blocked'); };
expect(true, {actions: ['disconnect']}, blank);
expect(true, {}, blank);
console.log('OK: gamepad movement, controls, menu repeat, focus, hotplug and policy fallback.');
