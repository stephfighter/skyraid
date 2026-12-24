// Fixed-step simulation. Distances are in logical pixels, time is in seconds.
(() => {
  'use strict';
  const W = 480, H = 270, PI = Math.PI, TAU = 2 * PI;
  const { sin, cos, abs, atan2, round, max, min, hypot } = Math;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => min(b, max(a, x));
  const inside = (p, margin) => p.x > -margin && p.x < W + margin &&
    p.y > -margin && p.y < H + margin;

  // Formation + altitude (0 at the top). Each route has a different rhythm.
  // S snake, V wedge, J jets, H helicopter, M mines, B bomber, X pincer,
  // D diving jets, W weaving patrol, E escorted bomber, T tandem helicopters.
  const routes = [
    'S3 S1 V4 J2 H4 S5 V2 B3 S3 X2 H1 W4 M3 J5 B2 S2 H4 X3 E3',
    'V2 J4 S5 M4 D1 H3 W3 B4 V1 X4 M2 T4 J2 S4 E2 V4 D5 B1 J4 E3',
    'J1 X3 V4 D2 W3 M3 J5 J2 H4 S1 T3 V4 X2 M4 W2 D4 E4 S2 J1 X3 B2',
    'S4 B2 D5 H1 M3 T4 V2 J4 W3 H3 E4 S1 M2 V5 T2 D2 X4 B3 W4 T3 E2',
    'W2 X4 H2 S3 D4 T3 M2 V4 H1 X3 W4 T2 S2 J3 S5 H4 V2 M2 T3 X4 S2 E4',
    'J4 E2 M3 V4 T2 W4 B1 X2 D4 M4 E3 S4 J2 T3 W2 M3 J4 B4 D2 X3 T2 E4',
    'D2 S4 W3 X2 E4 D5 M3 W4 J2 X4 B3 V2 T4 S5 X3 M2 D3 E1 J4 W3 V1 X3 E4',
    'V3 D1 E4 M3 W4 T2 X3 S1 J5 B2 M4 D4 T3 V1 E4 X2 W3 T4 M2 D1 S3 E4 X2 B3'
  ].map(row => row.split(' '));

  // Drone, interceptor, helicopter, bomber, mine. Hit boxes exclude wing tips.
  const hulls = [
    { w: 9, h: 6, hp: 1, cr: 10 },
    { w: 14, h: 7, hp: 2, cr: 15 },
    { w: 16, h: 10, hp: 4, cr: 25 },
    { w: 23, h: 12, hp: 8, cr: 40 },
    { w: 8, h: 8, hp: 1, cr: 5 }
  ];

  // Difficulty affects hostile fire, survivability and hulls, not wave timing
  // or progression prices. The middle preset is the original campaign.
  const difficulties = [
    { bonusHP: 3, hull: .85, boss: .80, speed: .78, rate: .82, grace: 1.2 },
    { bonusHP: 0, hull: 1,   boss: 1,   speed: 1,   rate: 1,   grace: 1 },
    { bonusHP: 0, hull: 1.15,boss: 1.2, speed: 1.2, rate: 1.15,grace: .9 }
  ];
  const weapons = [
    { name: 'salvo',   delay: 3.4 },
    { name: 'rocket',  delay: 3.0 },
    { name: 'cluster', delay: 4.2 },
    { name: 'pierce',  delay: 4.8 },
    { name: 'napalm',  delay: 4.0 }
  ];

  class Combat {
    constructor({ stage = 0, plane = 0, gun = 0, armor = 0, missile = 0, bomb = 0, sound,
      difficulty = 1, weapon = 0, event = () => {} } = {}) {
      this.stage = stage;
      this.plane = plane;
      this.gun = gun;
      this.missile = missile;
      this.sound = sound || (() => {});
      this.event = event;
      this.difficulty = difficulty;
      this.rules = difficulties[difficulty];
      this.weapon = weapon;
      this.specialDelay = weapons[weapon].delay;
      this.specialCooldown = 0;
      this.combo = this.comboTime = this.maxCombo = 0;
      this.multiplier = 1;
      this.damageTaken = 0;
      this.x = 78;
      this.y = 145;
      this.bank = this.fireTime = this.missileTime = 0;
      this.speed = [158, 195, 130][plane];
      this.hp = this.maxHp = [7, 6, 10][plane] + armor * 2 + this.rules.bonusHP;
      this.bombs = 2 + bomb;
      this.t = this.boost = this.invul = this.nova = this.shake = 0;
      this.progress = this.score = this.kills = this.credits = 0;
      this.duration = 61 + stage * 2;
      this.wave = 0;
      this.nextWave = .35;
      this.boss = this.result = null;
      this.enemies = [];
      this.shots = [];
      this.ordnance = [];
      this.bullets = [];
      this.beams = [];
      this.items = [];
      this.fx = [];
      this.bombHeld = false;
    }

    get damageLevel() {
      return this.hp < this.maxHp * .3 ? 2 : this.hp < this.maxHp * .6 ? 1 : 0;
    }

    step(dt, input) {
      if (this.result) return;
      this.t += dt;
      this.shake = max(0, this.shake - dt);
      this.nova = max(0, this.nova - dt);
      this.fx = this.fx.filter(f => {
        f.age += dt;
        if (f.age >= 0) {
          f.x += f.dx * dt;
          f.y += f.dy * dt;
        }
        return f.age < f.life;
      });
      if (this.end) {
        this.end.delay -= dt;
        if (this.end.delay <= 0) this.result = this.end.result;
        else if (this.end.result === 'win') this.x += 260 * dt;
        return;
      }
      this.comboTime -= dt;
      if (this.comboTime < 1e-8) this.resetCombo();
      this.movePlayer(dt, input);
      this.progress = min(1, this.t / this.duration);
      const route = routes[this.stage];
      if (this.wave < route.length && this.t >= this.nextWave) {
        this.spawnWave(route[this.wave++]);
        this.nextWave += (this.duration - 5) / route.length;
      }
      if (!this.boss && this.progress === 1) {
        this.enemies.length = 0;
        this.bullets.length = 0;
        const maxHp = round([110, 132, 163, 194, 224, 261, 305, 366][this.stage] * this.rules.boss);
        this.boss = { x: 550, y: 145, w: 45, h: 28, age: 0, phase: 0, hit: 0,
          hp: maxHp, maxHp, timer: 1.65, volley: 0 };
        this.sound('warning');
        this.event('boss', {});
      }
      this.updateEnemies(dt);
      if (this.boss) this.updateBoss(dt);
      this.updateShots(dt);
      if (this.boss && this.boss.hp <= 0) {
        this.finish('win');
        return;
      }
      this.updateThreats(dt);
      if (this.hp <= 0) {
        this.finish('loss');
        return;
      }
      this.updateItems(dt);
      this.enemies = this.enemies.filter(e => e.hp > 0 && e.x > -32);
    }

    movePlayer(dt, input) {
      const dx = input.x || 0, dy = input.y || 0;
      const dist = this.speed * dt / max(1, hypot(dx, dy));
      this.x = clamp(this.x + dx * dist, 20, W - 23);
      this.y = clamp(this.y + dy * dist, 34, H - 11);
      this.bank = abs(dy) > .12 ? Math.sign(dy) : 0;
      this.invul = max(0, this.invul - dt);
      this.boost = max(0, this.boost - dt);
      this.fireTime = max(0, this.fireTime - dt);
      this.missileTime = max(0, this.missileTime - dt);
      if (input.fire && !this.fireTime) {
        this.fireTime = [.13, .12, .16][this.plane] / (1 + this.gun * .07);
        const fire = (y, dy, damage, color = 0) => this.shots.push({
          x: this.x + 17, y: this.y + y, dx: 380, dy, color,
          damage: damage * (1 + this.gun * .14)
        });
        if (this.plane === 0) fire(0, 0, 1.5);
        if (this.plane === 1) {
          fire(0, 0, 1.1);
          for (const s of [-1, 1]) fire(s * 2, s * 59, .55, 1);
        }
        if (this.plane === 2) {
          for (const s of [-1, 1]) fire(s * 4, 0, 1.1, 1);
        }
        if (this.boost) {
          for (const s of [-1, 1]) fire(s * 8, s * 14, .45, 2);
        }
        this.sound('shot');
        this.event('shot', {});
      }
      if (input.fire && this.missile && !this.missileTime) {
        this.missileTime = .99 - this.missile * .15;
        this.shots.push({ x: this.x + 7, y: this.y + 6, dx: 206, dy: 45,
          damage: 1.3 + .55 * this.missile, missile: true });
        this.sound('missile');
        this.event('missile', {});
      }
      this.specialCooldown = max(0, this.specialCooldown - dt);
      if (this.specialCooldown < 1e-8) this.specialCooldown = 0;
      if (input.special && !this.specialCooldown) this.launchSpecial();
      if (input.bomb && !this.bombHeld && this.bombs && !this.nova) {
        this.bombs--;
        this.invul = 1.65;
        this.nova = .8;
        this.bombX = this.x;
        this.bombY = this.y;
        this.shake = .19;
        this.bullets.length = this.beams.length = 0;
        for (const e of this.enemies) if (e.x < W + 8) this.destroy(e);
        if (this.boss && this.boss.age >= 1.3) this.harm(this.boss, 18 + this.stage);
        this.sound('bomb');
        this.event('bomb', {});
      }
      this.bombHeld = !!input.bomb;
    }

    spawn(type, x, y, amp = 0, rate = 2, offset = 0) {
      const { w, h, hp, cr } = hulls[type];
      const speed = [95, 134, 64, 54, 75][type] * (1 + .037 * this.stage);
      const maxHp = hp * (1 + this.stage * .095) * this.rules.hull;
      this.enemies.push({ type, x, y, w, h, cr, amp, rate, offset, speed,
        hp: maxHp, maxHp, base: y, age: 0, hit: 0,
        timer: .6 + offset * .09 + (x - 480) / speed });
    }

    spawnWave([kind, lane]) {
      const y = 52 + lane * 31, s = y > 145 ? -1 : 1;
      const add = (type, x, alt, ...motion) => this.spawn(type, W + 26 + x, alt, ...motion);
      switch (kind) {
        case 'S':
          for (let i = 0; i < 5; i++) add(0, i * 31, y, 27, 2.4, i * .21);
          break;
        case 'V':
          add(1, 0, y);
          for (const d of [-1, 1]) for (let i = 1; i <= 2; i++) add(0, i * 33, y + d * 17 * i);
          break;
        case 'J':
          for (let i = 0; i < 3; i++) add(1, i * 84, y + s * i * 31, 16, 3.1, i);
          break;
        case 'D':
          for (let i = 0; i < 3; i++) add(1, 81 * i, 143, 94, 1.4, -s * (1.7 + i * .5));
          break;
        case 'W':
          for (let i = 0; i < 6; i++) add(0, 35 * i, y, 65, 2.1, i * PI);
          break;
        case 'X':
          for (const d of [-1, 1]) for (let i = 0; i < 2; i++)
            add(1, i * 98, 144, 81 - 28 * i, 1.12, d * 1.8);
          break;
        case 'H':
          add(2, 0, y, 26, 2.6);
          add(0, 98, y + s * 50, 16);
          add(0, 125, y + s * 67, 16);
          break;
        case 'T':
          for (const d of [-1, 1]) add(2, 36 + d * 36, y + d * 55, 25, 2.6, d);
          break;
        case 'M':
          for (let i = 0; i < 7; i++) if (i !== +lane && i !== +lane - 1)
            add(4, i % 2 * 27, 46 + i * 33, 9, 2.8, i);
          break;
        case 'B':
          add(3, 0, y, 24, 1.3);
          break;
        case 'E':
          add(3, 0, y, 21, 1.7);
          for (const d of [-1, 1]) {
            add(0, 38, y + d * 43, 13);
            add(1, 146, y + d * 61, 31);
          }
          break;
      }
    }

    updateEnemies(dt) {
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        e.age += dt;
        e.hit = max(0, e.hit - dt);
        e.x -= e.speed * dt;
        e.y = clamp(e.base + sin(e.age * e.rate + e.offset) * e.amp, 39, 253);
        e.timer -= dt * this.rules.rate;
        if (e.timer > 0 || e.x < this.x + 46 || e.x > W - 8) continue;
        const speed = 80 + this.stage * 7;
        if (e.type === 4) continue;
        if (e.type === 0 && e.offset === 0 && this.stage >= 1) this.fan(e, 1, 0, speed);
        const expert = this.difficulty === 2;
        if (e.type === 1) this.fan(e, expert || this.stage >= 5 ? 3 : 1, .34, speed * 1.15);
        if (e.type === 2) this.fan(e, expert || this.stage >= 3 ? 3 : 1, .32, speed);
        if (e.type === 3) this.fan(e, expert ? 7 : 5, .31, speed * .85, PI + .3 * sin(e.age), 1);
        e.timer = [8, 3, 1.74, 2, 0][e.type] - this.stage * .06;
      }
    }

    // Bullet groups share one origin, angular spacing and signed angular velocity.
    fan(o, count, gap, speed, angle, style = 0, turn = 0) {
      speed *= this.rules.speed;
      const x = o.x - (o.w || 0), y = o.y;
      if (angle === undefined) angle = atan2(this.y - y, this.x - x);
      for (let i = 0; i < count; i++) {
        const a = angle + (i - (count - 1) / 2) * gap;
        this.bullets.push({ x, y, dx: cos(a) * speed, dy: sin(a) * speed,
          turn, style, age: 0 });
      }
    }

    updateBoss(dt) {
      const b = this.boss;
      b.age += dt;
      b.hit = max(0, b.hit - dt);
      if (b.age < 1.3) {
        b.x = 550 - 154 * sin(1.2 * b.age);
        return;
      }
      if (!b.phase && b.hp <= b.maxHp / 2) {
        b.phase = 1;
        b.timer = .85;
        b.volley = 0;
        this.shake = .16;
        this.sound('phase');
        this.event('phase', {});
        this.burst(b.x - 24, b.y, 22);
      }
      const movement = [1, .9, 1.65, .95, 1.8, .75, 1.37, 1.1][this.stage];
      if (!this.beams.length) {
        const k = movement * (1 + b.phase * .25);
        b.y += clamp(144 + sin(b.age * k) * 73 - b.y, -85 * dt, 85 * dt);
        b.x = 379 + 18 * cos(b.age * .97) - (this.stage === 4 ? 61 * max(0, sin(2 * b.age)) : 0);
      }
      b.timer -= dt * this.rules.rate;
      if (b.timer > 0) return;
      const n = b.volley++, p = b.phase;
      const speed = 85 + this.stage * 5 + p * 13;
      const port = (offset, x = -24) => ({ x: b.x + x, y: b.y + offset });
      const beam = (y, delay = .96) => {
        this.beams.push({ x: b.x - 8, y, time: -delay, life: .42 });
      };
      const ring = (count, angle, turn = 0) =>
        this.fan(port(0), count, TAU / count, speed * .77, angle, 1, turn);
      switch (this.stage) {
        case 0: // Broadside followed by a telegraphed deck cannon.
          if (n % 4 === 3) {
            beam(b.y);
            b.timer = 1.95;
          } else {
            this.fan(b, 3 + p * 2, .30, speed);
            b.timer = 1.36 - p * .29;
          }
          break;
        case 1: // Alternating claws and a scorpion tail barrage.
          if (n % 5 === 4) ring(15 + p * 4, PI + b.age);
          else this.fan(port(n % 2 ? -24 : 22), 3 + 2 * p, .23, speed);
          b.timer = n % 5 === 4 ? 1.51 : .78;
          break;
        case 2: // Quick sweeps separated by twin wing lasers.
          if (n % 5 === 4) {
            beam(b.y - 29);
            beam(b.y + 29);
            b.timer = 1.87;
          } else {
            this.fan(b, 2 + p, .21, speed * 1.25);
            b.timer = .49;
          }
          break;
        case 3: // Counter-rotating frost rings and drifting mines.
          ring(14 + p * 4, b.age, n % 2 ? .26 : -.26);
          if (n % 3 === 1) {
            for (const d of [-1, 1]) this.spawn(4, b.x - 32, b.y + d * 30, 18);
          } else this.fan(b, 1 + p * 2, .2, speed * 1.2);
          b.timer = 1.28 - .19 * p;
          break;
        case 4: // The queen launches a swarm, then fires in short bursts.
          if (n % 6 === 0) {
            for (let i = 0; i < 3 + p; i++) this.spawn(0, b.x + i * 24, b.y, 56, 2.5, 2 * i);
          } else this.fan(b, 3, .24, speed);
          b.timer = n % 6 === 5 ? 1.28 : .54 - .09 * p;
          break;
        case 5: // Rising torpedo arcs and a horizontal depth charge.
          if (n % 4 === 3) {
            beam(b.y);
            if (p) beam(b.y + (b.y > 140 ? -62 : 62));
            b.timer = 1.75;
          } else {
            for (const d of [-1, 1])
              this.fan(port(d * 17), 3 + p, .24, speed, PI + d * .53, 1, -d * .38);
            this.fan(b, 1, 0, speed * 1.22);
            b.timer = 1.1;
          }
          break;
        case 6: // Rotating fire spirals and a shower of embers.
          if (n % 8 === 7) {
            this.fan(b, 7 + p * 2, .21, speed * 1.23);
            b.timer = 1.34;
          } else {
            this.fan(b, 4, .55, speed, PI + .55 * sin(n * .86), 1, cos(b.age) * .28);
            b.timer = .37 - p * .06;
          }
          break;
        case 7: // The station alternates three distinct batteries.
          if (n % 9 === 8) {
            for (const offset of [-55, 0, 55]) beam(b.y + offset, .86);
            b.timer = 1.85;
          } else if (n % 9 >= 5) {
            ring(18 + 4 * p, b.age, .2);
            b.timer = .72;
          } else {
            this.fan(port(29 * cos(n * PI)), 3 + p * 2, .24, speed);
            b.timer = .51 - p * .09;
          }
          break;
      }
    }

    launchSpecial() {
      const { name } = weapons[this.weapon];
      this.specialCooldown = this.specialDelay;
      const x = this.x + 14, y = this.y + 3;
      const launch = (dx, dy) => this.ordnance.push({ kind: name, x, y, dx, dy, age: 0 });
      switch (name) {
        case 'salvo':
          for (const dy of [-177, -66, 66, 177]) launch(177, dy);
          break;
        case 'rocket':
          for (const dy of [42, 117, 207]) launch(290, dy);
          break;
        case 'cluster': launch(286, 0); break;
        case 'pierce': launch(0, 0); break;
        case 'napalm': launch(244, -26); break;
      }
      this.sound(name);
      this.event('special', { weapon: this.weapon });
    }

    // Reserve targets within the salvo. Once every visible opponent has a
    // missile in pursuit, spare rockets focus the closest remaining threat.
    guide(s, targets, reserved) {
      let target, best = Infinity;
      for (const e of targets) {
        if (e.hp <= 0 || e.x < s.x || e.x > W) continue;
        const distance = hypot(e.x - s.x, e.y - s.y) + (reserved.has(e) ? W * 2 : 0);
        if (distance < best) { best = distance; target = e; }
      }
      if (target) {
        reserved.add(target);
        const a = atan2(target.y - s.y, target.x - s.x);
        s.dx = 305 * cos(a);
        s.dy = 305 * sin(a);
      } else {
        s.dx = 305;
        s.dy *= .8;
      }
    }

    updateSpecials(dt, targets) {
      // Processing a snapshot ensures that fragments start moving next tick.
      const active = this.ordnance;
      this.ordnance = [];
      const reserved = new Set();
      const visible = targets.filter(e => e.hp > 0 && e.x + e.w <= W);
      const near = (s, w, h) => visible.filter(e => e.hp > 0 &&
        abs(e.x - s.x) <= e.w + w && abs(e.y - s.y) <= e.h + h);
      for (const s of active) {
        s.age += dt;
        if (s.kind === 'pierce' || s.kind === 'fire') {
          const beam = s.kind === 'pierce';
          if (beam) {
            s.x = this.x + 15;
            s.y = this.y;
          } else s.x += dt * 48;
          // Both sustained weapons pulse damage, independent of display FPS.
          if (s.age >= (s.next || 0)) {
            s.next = (s.next || 0) + (beam ? .1 : .2);
            const hit = beam ? visible.filter(e => e.hp > 0 && e.x + e.w >= s.x &&
              abs(e.y - s.y) <= e.h + 6) : near(s, 54, 25);
            for (const e of hit) {
              this.harm(e, beam ? 2.2 : 1.8);
              if (beam) this.burst(max(s.x, e.x - e.w), s.y, 5);
            }
          }
          if (s.age < (beam ? .66 : 2.1)) this.ordnance.push(s);
          continue;
        }

        if (s.kind === 'salvo' && s.age >= .12) this.guide(s, targets, reserved);
        if (s.kind === 'napalm') s.dy += 100 * dt;
        s.x += s.dx * dt;
        s.y += s.dy * dt;
        if (s.kind === 'salvo') s.y = clamp(s.y, 30, H - 4);
        const contact = near(s, 5, 3)[0];
        const edge = s.y > H - 9 || s.x > W - 8;
        if (s.kind === 'cluster' && (s.age >= .56 || edge || near(s, 70, 28).length)) {
          this.burst(s.x, s.y, 12);
          for (let i = -5; i <= 5; i++) {
            const a = i * .20;
            this.ordnance.push({ kind: 'shard', x: s.x, y: s.y, age: 0,
              dx: 254 * cos(a), dy: 254 * sin(a) });
          }
          continue;
        }
        if (s.kind === 'rocket' && (contact || edge)) {
          for (const e of near(s, 39, 39)) this.harm(e, 5.2);
          this.burst(s.x, s.y, 22);
          continue;
        }
        if (s.kind === 'napalm' && (contact || edge || s.age >= .86)) {
          this.ordnance.push({ kind: 'fire', x: s.x, y: s.y, age: 0 });
          this.burst(s.x, s.y, 14);
          continue;
        }
        if (contact) {
          this.harm(contact, s.kind === 'shard' ? 2.75 : 2.4);
          this.burst(s.x, s.y, 7);
        } else if (inside(s, 8) && s.age < 2.5) this.ordnance.push(s);
      }
    }

    updateShots(dt) {
      const targets = this.boss && this.boss.age >= 1.3
        ? [...this.enemies, this.boss] : this.enemies;
      this.shots = this.shots.filter(s => {
        if (s.missile) {
          let target, best = Infinity;
          for (const e of targets) {
            if (e.hp <= 0 || e.x < s.x || e.x > W) continue;
            const d = hypot(e.x - s.x, e.y - s.y);
            if (d < best) { best = d; target = e; }
          }
          if (target) {
            const a = atan2(target.y - s.y, target.x - s.x);
            s.dx = 240 * cos(a);
            s.dy = 240 * sin(a);
          }
          this.spark(s.x - 4, s.y, -40, 0, .15, '#ffb440');
        }
        s.x += s.dx * dt;
        s.y += s.dy * dt;
        for (const e of targets) {
          if (e.hp <= 0 || e.x + e.w > W || abs(s.x - e.x) > e.w + 4 || abs(s.y - e.y) > e.h + 2) continue;
          this.harm(e, s.damage);
          this.burst(s.x, s.y, s.missile ? 6 : 3);
          return false;
        }
        return inside(s, 12);
      });
      if (this.ordnance.length) this.updateSpecials(dt, targets);
    }

    harm(e, damage) {
      e.hit = .04;
      e.hp = max(0, e.hp - damage);
      if (!e.hp && e !== this.boss) this.destroy(e);
    }

    resetCombo() {
      this.comboTime = this.combo = 0;
      this.multiplier = 1;
    }

    tallyKill(type, points) {
      this.kills++;
      this.combo++;
      this.maxCombo = max(this.maxCombo, this.combo);
      this.comboTime = 4;
      const multiplier = min(5, 1 + Math.floor(this.combo / 4));
      if (multiplier > this.multiplier) this.sound('combo');
      this.multiplier = multiplier;
      this.score += points * multiplier;
      this.event('kill', { type });
    }

    destroy(e) {
      e.hp = 0;
      this.burst(e.x, e.y, max(9, e.w));
      this.tallyKill(e.type, this.boss ? 0 : e.cr * 10);
      if (!this.nova) this.sound('explosion',e.x);
      // Reinforcements during the boss fight must not allow unlimited farming.
      if (this.boss) return;
      this.credits += e.cr;
      if (this.kills % 6 === 4) {
        const kind = ['boost', 'repair', 'star', 'boost', 'repair'][Math.floor(this.kills / 6) % 5];
        this.items.push({ x: min(W - 9, e.x), y: e.y, kind, age: 0 });
      }
    }

    updateItems(dt) {
      this.items = this.items.filter(item => {
        const dist = hypot(this.x - item.x, this.y - item.y);
        if (dist < 18) {
          if (item.kind === 'repair') this.hp = min(this.maxHp, this.hp + 2);
          if (item.kind === 'boost') this.boost = 9;
          if (item.kind === 'star') this.credits += 100;
          this.score += 250;
          this.sound('pickup',this.x,item.kind);
          this.event('pickup', { kind: item.kind });
          for (let i = 0; i < 10; i++) {
            const a = i * TAU / 10;
            this.spark(item.x, item.y, 85 * cos(a), 85 * sin(a), .3, '#c6ffff');
          }
          return false;
        }
        item.age += dt;
        if (dist < 32) {
          item.x += (this.x - item.x) * dt * 10;
          item.y += (this.y - item.y) * dt * 10;
        } else {
          item.x -= dt * 53;
          item.y = clamp(item.y + cos(item.age * 3) * dt * 27, 35, H - 11);
        }
        return item.x > -12;
      });
    }

    hit(source = 'collision') {
      if (this.invul) return;
      this.hp--;
      this.damageTaken++;
      this.resetCombo();
      this.invul = (1.55 - this.stage * .06) * this.rules.grace;
      this.shake = .16;
      this.sound('hit');
      this.event('hit', { source, hp: this.hp });
      this.burst(this.x - 8, this.y, 10);
    }

    updateThreats(dt) {
      for (const e of this.enemies) {
        if (e.hp > 0 && abs(e.x - this.x) < e.w + 3 && abs(e.y - this.y) < e.h + 3) this.hit();
      }
      const b = this.boss;
      if (b && abs(b.x - this.x) < b.w + 3 && abs(b.y - this.y) < b.h + 3) this.hit('boss');
      this.bullets = this.bullets.filter(p => {
        p.age += dt;
        if (p.turn && p.age < 2.8) {
          const a = p.turn * dt;
          const dx = p.dx;
          p.dx = dx * cos(a) - p.dy * sin(a);
          p.dy = dx * sin(a) + p.dy * cos(a);
        }
        p.x += p.dx * dt;
        p.y += p.dy * dt;
        if (hypot(p.x - this.x, p.y - this.y) < 6) {
          this.hit('bullet');
          return false;
        }
        return inside(p, 8) && p.age < 8;
      });
      this.beams = this.beams.filter(l => {
        const warming = l.time < 0;
        l.time += dt;
        if (l.time >= 0) {
          if (warming) this.sound('laser');
          if (this.x < l.x && abs(this.y - l.y) < 8) this.hit('laser');
        }
        return l.time < l.life;
      });
    }

    finish(result) {
      this.end = { result, delay: result === 'win' ? 1.6 : .88 };
      this.bullets.length = this.beams.length = this.shots.length = this.ordnance.length = 0;
      this.shake = .45;
      this.sound('destroy');
      if (result === 'loss') {
        this.burst(this.x, this.y, 32);
        return;
      }
      this.tallyKill('boss', 5000 + this.stage * 1000);
      this.credits += 280 + this.stage * 30;
      for (let i = 0; i < 8; i++) {
        const x = this.boss.x + 36 * sin(i * 5), y = this.boss.y + 21 * cos(i * 3);
        this.burst(x, y, 23 + i * 2, i * .094);
      }
    }

    spark(x, y, dx, dy, life, color, delay = 0) {
      this.fx.push({ x, y, dx, dy, life, color, age: -delay });
    }

    burst(x, y, radius, delay = 0) {
      const life = .07 + radius * .016;
      this.fx.push({ x, y, dx: -18, dy: 0, age: -delay, life, radius });
      for (let i = 0; i < radius; i++) {
        const a = i * 2.4 + this.t * 42, v = 50 + (i * 19) % 63;
        this.spark(x, y, v * cos(a) - 25, v * sin(a), life * (.74 + i % 3 * .19),
          ['#fff8c0', '#ffbc3d', '#fb5b29'][i % 3], delay);
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const t = this.t;
      if (this.shake && !reducedMotion?.matches) {
        const m = min(3, 21 * this.shake);
        ctx.fillStyle = '#141935';
        ctx.fillRect(0, 0, W, H);
        ctx.translate(round(m * sin(113 * t)), round(m * cos(83 * t)));
      }
      window.Scenery.draw(ctx, this.stage, t);
      drawEntities(ctx, this);
      drawEffects(ctx, this);
      ctx.restore();
    }
  }

  // All effects use integer pixel spans, including the edges of expanding rings.
  function rect(c, color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(round(x), round(y), w, h);
  }

  function disc(c, color, x, y, r, width = r) {
    c.fillStyle = color;
    const inner = max(0, r - width);
    for (let j = max(-r, -y); j <= min(r, H - y); j++) {
      const dx = round(Math.sqrt(r * r - j * j));
      const gap = abs(j) < inner ? round(Math.sqrt(inner * inner - j * j)) : 0;
      if (gap) {
        c.fillRect(x - dx, y + j, dx - gap + 1, 1);
        c.fillRect(x + gap, y + j, dx - gap + 1, 1);
      } else c.fillRect(x - dx, y + j, dx * 2 + 1, 1);
    }
  }

  function drawItem(c, p) {
    const x = round(p.x), y = round(p.y);
    const color = { repair: '#ff4051', boost: '#11ccf9', star: '#ffbf15' }[p.kind];
    rect(c, '#181338', x - 6, y - 9, 13, 19);
    rect(c, '#181338', x - 9, y - 6, 19, 13);
    rect(c, color, x - 6, y - 7, 13, 15);
    rect(c, color, x - 7, y - 6, 15, 13);
    rect(c, '#1e2552', x - 5, y - 5, 11, 11);
    const glyph = {
      repair: ['0011100', '0011100', '1111111', '1111111', '1111111', '0011100', '0011100'],
      boost: ['1000100', '1100110', '1110111', '01110111', '1110111', '1100110', '1000100'],
      star: ['0001000', '0011100', '1111111', '0111110', '0011100', '0110110', '0100010']
    }[p.kind];
    glyph.forEach((row, i) => {
      for (let j = 0; j < row.length; j++)
        if (row[j] === '1') rect(c, color, x - 3 + j, y - 3 + i, 1, 1);
    });
    rect(c, '#fffdd9', x - 5 + Math.floor(p.age * 24) % 8, y - 7, 4, 1);
  }

  // Flash only the opaque sprite pixels, never the surrounding rectangle.
  let scratch;
  function paintUnit(c, e, render, i, t) {
    if (!e.hit || reducedMotion?.matches) {
      render(c, i, round(e.x), round(e.y), t, e.phase);
      return;
    }
    if (!scratch) {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 112;
      scratch = canvas.getContext('2d');
    }
    scratch.clearRect(0, 0, 160, 112);
    render(scratch, i, 80, 56, t, e.phase);
    scratch.globalCompositeOperation = 'source-atop';
    rect(scratch, 'rgba(255,235,200,.33)', 0, 0, 160, 112);
    scratch.globalCompositeOperation = 'source-over';
    c.drawImage(scratch.canvas, round(e.x) - 80, round(e.y) - 56);
  }

  function drawSpecial(c, s) {
    const x = round(s.x), y = round(s.y);
    const frame = reducedMotion?.matches ? 0 : Math.floor(s.age * 20);
    if (s.kind === 'pierce') {
      const length = max(0, W - x);
      rect(c, '#35166b', x, y - 6, length, 13);
      rect(c, '#874aff', x, y - 5, length, 11);
      rect(c, '#24c5ff', x, y - 3, length, 7);
      rect(c, '#e8ffff', x, y - 1, length, 3);
      for (let i = 0; i < length; i += 4) {
        const k = frame * 1.6 + i * .12;
        const d = round(6 + 2 * cos(k) + sin(3 * k));
        rect(c, '#63f9ff', x + i, y + d, 4, 1);
        rect(c, '#63f9ff', x + i, y - d, 4, 1);
      }
      disc(c, '#0aa6ff', x, y, 9);
      disc(c, '#c6ffff', x, y, 7);
      rect(c, '#ffffff', x - 1, y - 12, 3, 25);
      return;
    }
    if (s.kind === 'fire') {
      // Stagger the flame fronts so the actual damage area stays visible.
      c.save();
      c.globalAlpha = clamp((2.1 - s.age) * 4, 0, .86);
      for (let i = 0; i < 17; i++) {
        const k = frame * .68 + i * 2.2;
        const px = x + i * 6 - 48, py = y + 8 + round(5 * sin(i * 3 + k));
        const size = round(12 + cos(k) * 2);
        const height = round(15 + sin(2 * k) * 8);
        disc(c, '#9d2243', px, py, size);
        disc(c, '#ef341b', px, py - 1, size - 2);
        rect(c, '#ff7624', px - 3, py - height, 7, height + 5);
        rect(c, '#ffdf3c', px - 3, py - height + 6, 5, height);
        rect(c, '#fff5a8', px - 1, py - 2, 3, 6);
        rect(c, '#ffb52e', px - 5, py - height - 5, 2, 3);
      }
      c.restore();
      return;
    }
    if (s.kind === 'cluster' || s.kind === 'napalm') {
      const napalm = s.kind === 'napalm';
      rect(c, '#171434', x - 10, y - 5, 16, 11);
      rect(c, '#7896b8', x - 9, y - 4, 14, 9);
      rect(c, '#d6f3ff', x - 8, y - 3, 14, 2);
      rect(c, '#26304f', x - 7, y + 1, 13, 3);
      rect(c, napalm ? '#ff8723' : '#40ffad', x - 2, y - 4, 4, 9);
      rect(c, napalm ? '#fd4522' : '#1ed6c4', x + 5, y - 3, 4, 7);
      rect(c, '#fff8ac', x - 15, y - 1, 6, 3);
      return;
    }
    // Sample along the velocity vector instead of rotating a low-res bitmap.
    const size = hypot(s.dx, s.dy);
    const rocket = s.kind === 'rocket', shard = s.kind === 'shard';
    const trail = rocket ? '#ff8b26' : shard ? '#38ed87' : '#248aff';
    const length = shard ? 8 : rocket ? 27 : 20;
    for (let i = length; i >= 0; i--) {
      const px = x - i * s.dx / size, py = y - i * s.dy / size;
      if (i > (shard ? 3 : 11)) {
        if (i < length - 3 || (frame + i) % 2)
          rect(c, trail, px, py - 1, 2, 3);
        if (!shard && i < length - 3) rect(c, '#fff7ab', px, py, 1, 1);
      } else {
        const r = i < 2 || shard ? 2 : rocket ? 4 : 3;
        rect(c, '#111837', px - 1, py - r, 3, 2 * r + 1);
        rect(c, i < 4 ? trail : '#86a4cc', px, py - r + 1, 2, 2 * r - 1);
        rect(c, '#ffffff', px, py - 1, 1, 1);
      }
    }
  }

  function drawEntities(c, g) {
    const { Sprites } = window;
    for (const s of g.ordnance) if (s.kind === 'fire') drawSpecial(c, s);
    for (const e of g.enemies) {
      if (e.x < W + e.w) paintUnit(c, e, Sprites.enemy, e.type, g.t);
    }
    if (g.boss && g.boss.hp > 0) paintUnit(c, g.boss, Sprites.boss, g.stage, g.t);
    for (const s of g.shots) {
      if (s.missile) {
        rect(c, '#172149', s.x - 6, s.y - 2, 11, 5);
        rect(c, '#ecf8ff', s.x - 5, s.y - 1, 8, 3);
        rect(c, '#ff3428', s.x + 2, s.y - 1, 3, 3);
        rect(c, '#ffe567', s.x - 8, s.y - 1, 3, 3);
      } else {
        const color = ['#0470cc', '#f35723', '#0fb58f'][s.color];
        const halo = ['#27e4ff', '#ffc239', '#71ffc8'][s.color];
        rect(c, color, s.x - 11, s.y - 1, 16, 3);
        rect(c, color, s.x - 5, s.y - 2, 9, 5);
        rect(c, halo, s.x - 5, s.y - 1, 9, 3);
        rect(c, '#ffffff', s.x - 8, s.y, 12, 1);
      }
    }
    for (const s of g.ordnance) if (s.kind !== 'fire') drawSpecial(c, s);
    for (const p of g.items) drawItem(c, p);
    if (g.hp > 0) {
      const x = round(g.x), y = round(g.y);
      if (g.invul) {
        disc(c, 'rgba(93,243,255,.25)', x, y, 23);
        disc(c, '#88faff', x, y, 23, 1);
        if (!reducedMotion?.matches && Math.floor(g.t * 9) % 2) c.globalAlpha = .7;
      }
      Sprites.player(c, g.plane, x, y, g.t, g.bank);
      c.globalAlpha = 1;
    }
  }

  function drawEffects(c, g) {
    window.FlightEffects.draw(c, g);
    if (g.nova) {
      const r = round((.8 - g.nova) * 730);
      const x = round(g.bombX), y = round(g.bombY);
      disc(c, 'rgba(126,242,255,.24)', x, y, r, 20);
      disc(c, '#68ffff', x, y, r, 4);
      disc(c, '#fffbe6', x, y, r, 2);
      disc(c, '#ffffff', x, y, round(r * .79), 1);
    }
    for (const l of g.beams) {
      const x = round(l.x), y = round(l.y);
      if (abs(y - g.boss.y) > 40) {
        // Satellite emitters flank the submarine and the orbital station.
        disc(c, '#21153d', x, y, 11);
        disc(c, '#86749c', x, y, 10);
        disc(c, '#352444', x, y, 8);
        rect(c, '#ff4466', x - 1, y - 10, 3, 21);
      }
      if (l.time < 0) {
        rect(c, 'rgba(70,0,42,.35)', 0, y - 1, x, 3);
        for (let j = round(-l.time * 60) % 12; j < x; j += 12)
          rect(c, '#ff416a', j, y, 7, 1);
        disc(c, '#ff205a', x, y, round(11 + 8 * l.time));
        disc(c, '#fff2a1', x, y, round(7 + 4 * l.time));
      } else {
        rect(c, '#791447', 0, y - 6, x, 13);
        rect(c, '#ff205f', 0, y - 5, x, 11);
        rect(c, '#ff9c4a', 0, y - 3, x, 7);
        rect(c, '#fffbdd', 0, y - 1, x, 3);
      }
    }
    // Enemy ammunition stays legible above every other effect.
    for (const p of g.bullets) {
      const x = round(p.x), y = round(p.y);
      rect(c, '#390f40', x - 4, y - 2, 9, 5);
      rect(c, '#390f40', x - 2, y - 4, 5, 9);
      rect(c, p.style ? '#ff4a1f' : '#ff1762', x - 3, y - 2, 7, 5);
      rect(c, p.style ? '#ff4a1f' : '#ff1762', x - 2, y - 3, 5, 7);
      rect(c, p.style ? '#ffdd49' : '#ff91af', x - 2, y - 2, 5, 5);
      rect(c, '#fffde8', x - 1, y - 1, 3, 3);
    }
  }

  window.Combat = Combat;
})();
