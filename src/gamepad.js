// Poll once per animation frame. Keep button history across every screen.
window.SkyPad = (() => {
  'use strict';
  const deadZone = .2;
  const repeatDelay = 400, repeatInterval = 180;
  let connected = false, previous = {}, direction = '', repeatAt = Infinity;
  let sync = false;

  // A hidden tab may stop receiving animation frames altogether.
  window.addEventListener?.('blur', () => { sync = true; });
  document.addEventListener?.('visibilitychange', () => { sync = true; });

  function sample(pad) {
    // Standard Gamepad API layout. Analog triggers may report only a value.
    const down = index => {
      const button = pad.buttons?.[index];
      return !!button?.pressed || button?.value >= .5;
    };
    const axis = index => {
      const value = pad.axes?.[index];
      return Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0;
    };
    const left = down(14), right = down(15), up = down(12), downArrow = down(13);
    const digital = left || right || up || downArrow;
    let x = digital ? right - left : axis(0);
    let y = digital ? downArrow - up : axis(1);
    // Radial dead zone preserves heading and allows fine movement at low speed.
    const length = Math.hypot(x, y);
    const speed = digital ? 1 : (Math.min(1, length) - deadZone) / (1 - deadZone);
    if (length <= deadZone) x = y = 0;
    else {
      x *= speed / length;
      y *= speed / length;
    }
    return {x, y, a: down(0), b: down(1), trigger: down(7),
      special: down(2) || down(5), start: down(9)};
  }

  function poll() {
    try {
      const pads = navigator.getGamepads?.();
      if (!pads) return null;
      let first = null;
      // Skip sparse slots and idle controllers. Never inspect a device ID.
      for (const pad of pads) {
        if (!pad || pad.connected === false) continue;
        const state = sample(pad);
        if (state.x || state.y || state.a || state.b || state.trigger ||
            state.special || state.start) return state;
        first ||= state;
      }
      return first;
    } catch {
      // The embedding page can block the Gamepad API via Permissions Policy.
      return null;
    }
  }

  function menuDirection(x, y) {
    // Give the current direction a small advantage near diagonals. A lower
    // release threshold prevents jitter from restarting auto-repeat.
    const horizontal = direction === 'left' || direction === 'right';
    const dx = Math.abs(x), dy = Math.abs(y);
    const across = dx + (horizontal ? .1 : 0) > dy + (direction && !horizontal ? .1 : 0);
    const next = across ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
    return (across ? dx : dy) >= (next === direction ? .3 : .5) ? next : '';
  }

  function read(flight) {
    const actions = [];
    const result = {connected, x: 0, y: 0, fire: false, bomb: false, special: false, actions};
    if (document.hidden || document.hasFocus?.() === false) {
      sync = true;
      return result;
    }
    const pad = poll();
    if (!!pad !== connected) {
      connected = result.connected = !!pad;
      actions.push(connected ? 'connect' : 'disconnect');
    }
    if (!pad) {
      previous = {};
      direction = '';
      repeatAt = Infinity;
      sync = false;
      return result;
    }

    const next = menuDirection(pad.x, pad.y);
    const now = performance.now();
    const pause = pad.start && !previous.start;
    const pressedA = pad.a && !previous.a;
    const pressedB = pad.b && !previous.b;
    if (sync || pause || flight || !next) repeatAt = Infinity;
    if (!sync) {
      if (pause) actions.push('pause');
      else if (flight) {
        result.x = pad.x;
        result.y = pad.y;
        result.fire = pad.a || pad.trigger;
        result.bomb = pressedB;
        result.special = pad.special;
      } else if (pressedB || pressedA) {
        actions.push(pressedB ? 'back' : 'confirm');
        repeatAt = Infinity;
      } else if (next && (next !== direction || now >= repeatAt)) {
        actions.push(next);
        repeatAt = now + (next !== direction ? repeatDelay : repeatInterval);
      }
    }
    // A held shot, bomb or movement must never click through a pause/report.
    previous = pad;
    direction = next;
    sync = false;
    return result;
  }

  return {read};
})();
