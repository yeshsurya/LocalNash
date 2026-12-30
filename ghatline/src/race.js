import { Road } from './road.js';
import { mulberry32, clamp, lerp } from './rng.js';
import {
  ATTACKS, BIKES, COMBAT, CRASH, HANDLING as H, KMH, RIVALS, STEP, VEHICLES,
  armedRivals, policeCount, raceLength, rivalTop, trafficPerKm,
} from './config.js';

const G = 9.81;
const RIDER_LEN = 1.05; // half length of a bike
const RIDER_WID = 0.36;

function makeRider(o) {
  return {
    s: 0, d: 0, v: 0, vd: 0, lean: 0, y: 0, vy: 0, air: false,
    hp: COMBAT.health, maxHp: COMBAT.health, cond: 100, state: 'ride', timer: 0, safe: 0,
    throttle: 0, brake: 0, steer: 0, shove: 0, wobble: 0,
    weapon: null, attack: null, cool: 0, sinceHit: 99, staggered: 0, kos: 0, finished: 0,
    crashD: 0, crashS: 0, crashV: 0, bodyS: 0, bodyD: 0, cause: '', top: 40, accel: 5, grip: 1, ...o,
  };
}
const engine = (bike) => {
  const top = bike.top * KMH;
  // Pull that reaches 100 km/h in the quoted time with drag rising toward top speed
  return { top, accel: (100 * KMH / bike.t100) * (1 + 0.42 * Math.min(1, 100 / bike.top)) };
};

export class Race {
  constructor({ track, seed = 1, level = 1, mode = 'career', bike = 'bijli', grudges = {}, color = 0xb5121b, rivals = true }) {
    this.track = track; this.level = level; this.mode = mode;
    this.endless = mode !== 'career';
    this.rng = mulberry32(seed ^ 0x51ed27);
    this.road = new Road(track, seed);
    this.length = this.endless ? Infinity : raceLength(level);
    this.time = 0; this.countdown = 3; this.over = null; this.score = 0; this.events = [];
    this.wet = track.wet; this.passed = 0; this.nearMisses = 0;
    this.input = { throttle: 0, brake: 0, steer: 0, punch: false, kick: false, grab: false };

    const b = BIKES[bike];
    this.player = makeRider({ id: 'player', name: 'You', player: true, bike, color, helmet: 0xe9e6de, ...engine(b) });
    this.riders = [this.player];
    if (rivals) this._spawnRivals(grudges);
    this.police = [];
    this.traffic = [];
    this.nextOwn = 160; this.nextOncoming = 220;
    this._traffic();
    this._grid();
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  // Endless gets harder as you go: one level every 3 km
  get heat() { return this.endless ? clamp(1 + this.player.s / 3000, 1, 5) : this.level; }

  _spawnRivals(grudges) {
    const n = this.endless ? 5 : RIVALS.length, lv = this.level, top = rivalTop(lv);
    const pool = RIVALS.map((r) => ({ r, k: this.rng() })).sort((a, b) => a.k - b.k).slice(0, n);
    const armed = new Set(pool.map((p, i) => i).sort(() => 0).slice(0, this.endless ? 2 : armedRivals(lv)));
    pool.forEach(({ r }, i) => {
      const t = top * r.pace * KMH;
      const bike = top * r.pace > 205 ? 'vajra' : top * r.pace > 178 ? 'garuda' : i % 2 ? 'toofan' : 'bijli';
      const hp = Math.round(60 + 60 * clamp((lv - 1) / 4 * 0.7 + r.aggression * 0.3, 0, 1));
      this.riders.push(makeRider({
        id: r.name, name: r.name, color: r.color, helmet: r.helmet, bike, top: t, accel: lerp(4.2, 9, (lv - 1) / 4) * (0.92 + r.pace * 0.1),
        hp, maxHp: hp, pace: r.pace, aggression: r.aggression, grip: r.grip, grudge: grudges[r.name] || 0,
        weapon: armed.has(i) ? (this.rng() < 0.6 ? 'lathi' : 'chain') : null, ai: { d: 0, think: this.rng() * 0.3, next: 2 + this.rng() * 4 },
      }));
    });
  }

  _grid() {
    // Player starts last; two columns on our side of the road
    const rs = [...this.riders.filter((r) => !r.player), this.player], n = rs.length;
    rs.forEach((r, i) => {
      r.s = 20 + (n - 1 - i) * 4.2; r.d = i % 2 ? -1.1 : -3.4;
      if (r.ai) r.ai.d = r.d;
      if (this.endless && !r.player) { r.s = 120 + i * 90; r.v = r.top * 0.6; }
    });
  }

  // --- Traffic ---------------------------------------------------------------------------------
  _pick() {
    const list = Object.entries(VEHICLES).filter(([, v]) => this.track.big || !v.big);
    let t = this.rng() * list.reduce((a, [, v]) => a + v.w, 0);
    for (const [k, v] of list) if ((t -= v.w) <= 0) return k;
    return list[0][0];
  }
  _vehicle(s, dir) {
    const type = this._pick(), t = VEHICLES[type], half = this.road.half(s);
    return {
      id: `${type}${s | 0}${dir}`, type, dir, s, len: t.len, wid: t.wid, h: t.h, v: lerp(t.v[0], t.v[1], this.rng()) * KMH, shade: this.rng(),
      hug: 0.3, d: dir * -1 * (half - t.wid / 2 - 0.3), drift: 0, signal: 0, nextDrift: 4 + this.rng() * 14, hit: 0, seen: false,
    };
  }
  _traffic() {
    const p = this.player.s, per = trafficPerKm(this.heat) * this.track.traffic / 2; // each direction
    // Own-direction vehicles are caught up; oncoming ones arrive, so both are laid on the road ahead
    while (this.nextOwn < p + 950) { this.traffic.push(this._vehicle(this.nextOwn, 1)); this.nextOwn += (1000 / per) * (0.55 + this.rng() * 0.9); }
    while (this.nextOncoming < p + 950) { this.traffic.push(this._vehicle(this.nextOncoming, -1)); this.nextOncoming += (1000 / per) * (0.55 + this.rng() * 0.9); }
    if (this.traffic.length && this.traffic.some((t) => t.s < p - 160)) this.traffic = this.traffic.filter((t) => t.s >= p - 160);
  }
  _moveTraffic(dt) {
    // Spawn cursors drift with the stream, so density holds when the player is slow
    this.nextOwn += 15 * dt; this.nextOncoming -= 15 * dt;
    for (const t of this.traffic) {
      let v = t.v;
      for (const o of this.traffic) {
        if (o === t || o.dir !== t.dir) continue;
        const gap = (o.s - t.s) * t.dir;
        if (gap > 0 && gap < 26 + (o.len + t.len) / 2) v = Math.min(v, o.v * clamp((gap - (o.len + t.len) / 2) / 14, 0, 1));
      }
      if (t.hit > 0) { t.hit -= dt; v *= 0.3; }
      t.s += v * t.dir * dt; t.now = v;
      const half = this.road.half(t.s), home = half - t.wid / 2 - t.hug;
      // A driver may ease toward the centre, but only after a second of indicator, and never
      // so far that the widest oncoming vehicle would close the road
      t.nextDrift -= dt;
      const widest = this.track.big ? 2.45 : 1.84, room = clamp((half * 2 - widest - 0.3 - t.wid - t.hug - 2.65) / 2, 0, 1.2); // halved: the oncoming driver may drift too
      if (t.nextDrift <= 0) {
        if (!t.signal) { t.signal = 1; t.nextDrift = 1; t.want = t.drift > 0.2 ? 0 : room; } else { t.drift = t.want; t.signal = 0; t.nextDrift = 6 + this.rng() * 12; }
      }
      const target = -t.dir * (home - Math.min(t.drift, room));
      t.d += clamp(target - t.d, -1.1 * dt, 1.1 * dt);
    }
  }

  // --- Riding ----------------------------------------------------------------------------------
  _ride(r, dt) {
    const road = this.road, half = road.half(r.s), k = road.curve(r.s), grip = this.wet ? H.wetGrip : 1;
    let top = r.top * (r.boost || 1);
    const off = Math.abs(r.d) > half;
    if (off) top *= H.shoulderCap;
    if (r.air) {
      r.vy -= G * dt; r.y += r.vy * dt;
      if (r.y <= 0) {
        r.y = 0; r.air = false; this.emit('land', { r, hard: r.vy < -4 });
        if (Math.abs(r.lean) > H.landingLean) return this.crash(r, 'Landed too far over', CRASH.object);
      }
    } else {
      const pull = r.accel * Math.max(0, 1 - (r.v / top) ** 2.2) * r.throttle;
      r.v += (r.v > top ? -Math.min(12, (r.v - top) * 1.6 + 2) : pull) * dt;
      if (r.brake) r.v -= H.brake * (this.wet ? 0.85 : 1) * r.brake * dt;
      else if (!r.throttle) r.v -= (H.coast + r.v * 0.012) * dt;
      r.v -= road.at(r.s, this._f || (this._f = {})).g * 3.2 * dt;
      r.v = Math.max(0, r.v);
      const auth = H.lateral * grip * (1 - H.topSpeedLoss * clamp(r.v / r.top, 0, 1)) * Math.min(1, r.v / 7);
      const steer = r.wobble > 0 ? r.steer * 0.5 + Math.sin(this.time * 26) * 0.35 : r.steer;
      r.vd += (steer * auth - r.vd) * Math.min(1, H.response * dt);
      // Launch over a crest when the road falls away faster than gravity can follow
      const c = road.crest(r.s);
      if (r.v > H.launchSpeed && -c * r.v * r.v > G * 0.55) { r.air = true; r.vy = clamp(-c * r.v * r.v * 0.16, 1, 4.2); this.emit('jump', { r }); }
    }
    r.wobble = Math.max(0, r.wobble - dt);
    const push = (k * r.v * r.v * H.push) / grip; // outward on a bend: left bend (+k) pushes right (+d)
    r.d += (r.vd + (r.air ? 0 : push) + r.shove) * dt;
    r.shove *= Math.exp(-5.5 * dt);
    r.s += (r.v / Math.max(0.4, 1 + k * r.d)) * dt;
    const want = clamp((r.vd / 9) * 0.75 - clamp(k * r.v * r.v / G, -0.8, 0.8) * 0.6, -H.maxLean, H.maxLean);
    r.lean += (want - r.lean) * Math.min(1, 8 * dt);

    // Parapet, cliff or snow wall
    const edge = half + 2.35;
    if (Math.abs(r.d) > edge) {
      const side = Math.sign(r.d), into = (r.vd + push + r.shove) * side;
      r.d = side * edge;
      if (into > 6.2 && r.v > 24 && r.safe <= 0) return this.crash(r, 'Hit the barrier', CRASH.object);
      r.v *= 1 - 0.9 * dt; r.vd = -side * 1.2; r.shove = 0;
      if (!r.scrape) { r.scrape = 0.4; if (r.safe <= 0) r.cond -= 2; this.emit('scrape', { r }); }
    }
    r.scrape = Math.max(0, (r.scrape || 0) - dt);
  }

  crash(r, cause, damage = CRASH.object, knock = 1) {
    if (r.state !== 'ride') return;
    r.state = 'crash'; r.cause = cause; r.cond = Math.max(0, r.cond - damage);
    r.crashV = r.v; r.crashS = r.s; r.crashD = r.d; r.air = false;
    const throwDist = clamp(r.v * 0.36, 3, 17) * knock, half = this.road.half(r.s);
    r.bodyS = r.s + throwDist; r.bodyD = clamp(r.d + r.vd * 0.5 + r.shove, -half - 1.8, half + 1.8);
    r.runTime = throwDist / 5.2; r.timer = 0; r.slide = clamp(r.v * 0.3, 1, 13); r.endD = clamp(r.d + Math.sign(r.d || 1) * 1.2, -half - 1.6, half + 1.6);
    if (r.weapon) { this.emit('drop', { r, weapon: r.weapon }); r.weapon = null; }
    r.attack = null; r.v = 0; r.vd = 0; r.shove = 0; r.lean = 0; r.y = 0;
    this.emit('crash', { r, cause });
    if (r.player && r.cond <= 0) this.finish('wrecked');
  }
  // Tumble, get up, run back to the bike, climb on: 4 to 8 seconds in all
  _down(r, dt) {
    r.timer += dt;
    const slideT = Math.min(1, r.timer / 0.9);
    r.s = r.crashS + r.slide * (1 - (1 - slideT) ** 2); r.d = lerp(r.crashD, r.endD, slideT);
    const lie = 2.1, run = lie + Math.max(0.6, Math.abs(r.bodyS - (r.crashS + r.slide)) / 5.2 + r.runTime * 0.35), mount = run + 1.1;
    r.phase = r.timer < 1.1 ? 'fly' : r.timer < lie ? 'lie' : r.timer < run ? 'run' : 'mount';
    r.runT = clamp((r.timer - lie) / (run - lie), 0, 1); r.mountT = clamp((r.timer - run) / 1.1, 0, 1);
    if (r.timer >= mount) {
      r.state = 'ride'; r.safe = 2.2; r.v = 4; r.timer = 0; r.sinceHit = 99;
      if (r.hp <= 0) r.hp = Math.min(50, r.maxHp);
      this.emit('remount', { r });
    }
  }

  // --- Combat ----------------------------------------------------------------------------------
  _target(r, reach) {
    let best = null, bd = 1e9;
    for (const o of this._all()) {
      if (o === r || o.state !== 'ride' || o.gone) continue;
      const ds = Math.abs(o.s - r.s), dd = Math.abs(o.d - r.d);
      if (ds > COMBAT.along || dd > reach || Math.abs(o.v - r.v) > COMBAT.speedGap || Math.abs(o.y - r.y) > 1) continue;
      if (dd + ds * 0.5 < bd) { bd = dd + ds * 0.5; best = o; }
    }
    return best;
  }
  startAttack(r, kind) {
    if (r.state !== 'ride' || r.cool > 0 || r.attack || this.countdown > 0) return false;
    const type = kind === 'kick' ? 'kick' : r.weapon || 'punch', a = ATTACKS[type];
    // Face the nearest rider alongside, or the emptier swing if nobody is there
    const near = this._all().filter((o) => o !== r && o.state === 'ride' && Math.abs(o.s - r.s) < 5).sort((p, q) => Math.abs(p.d - r.d) - Math.abs(q.d - r.d))[0];
    r.attack = { type, t: 0, side: near ? Math.sign(near.d - r.d) || 1 : r.lean < 0 ? -1 : 1, done: false, a };
    r.cool = a.cooldown + a.windup;
    this.emit('swing', { r, type });
    return true;
  }
  grab(r) {
    if (r.state !== 'ride' || r.cool > 0 || r.weapon) return false;
    r.cool = 0.5; r.grabT = 0.35;
    const foe = this._all().filter((o) => o !== r && o.state === 'ride' && o.weapon && o.attack && !o.attack.done && o.attack.type !== 'kick' && o.attack.t <= COMBAT.grabWindow)
      .find((o) => Math.abs(o.s - r.s) < 2.4 && Math.abs(o.d - r.d) < 2.4);
    if (!foe) { this.emit('grabMiss', { r }); return false; }
    r.weapon = foe.weapon; foe.weapon = null; foe.attack = null; foe.cool = 1.2; foe.staggered = 0.6;
    this.emit('grab', { r, from: foe, weapon: r.weapon });
    return true;
  }
  _fight(r, dt) {
    r.cool = Math.max(0, r.cool - dt); r.staggered = Math.max(0, r.staggered - dt); r.grabT = Math.max(0, (r.grabT || 0) - dt);
    r.sinceHit += dt; r.safe = Math.max(0, r.safe - dt);
    if (r.state !== 'ride') return;
    if (r.sinceHit > COMBAT.regenDelay) r.hp = Math.min(r.maxHp, r.hp + COMBAT.regen * dt);
    const at = r.attack;
    if (!at) return;
    at.t += dt;
    if (!at.done && at.t >= at.a.windup) {
      at.done = true;
      const o = this._target(r, at.a.reach);
      if (o && o.safe <= 0) this._hit(r, o, at);
    }
    if (at.t >= at.a.windup + 0.28) r.attack = null;
  }
  _hit(r, o, at) {
    const side = Math.sign(o.d - r.d) || at.side;
    o.hp = Math.max(0, o.hp - at.a.damage); o.sinceHit = 0; o.staggered = 0.3; o.lastHitBy = r; o.lastHitT = this.time;
    if (at.a.shove) o.shove += side * at.a.shove * 5.5;
    if (at.a.slow) o.v = Math.max(0, o.v - at.a.slow);
    if (r.player && o.ai) { o.grudge = (o.grudge || 0) + 1; o.hitByPlayer = true; }
    this.emit('hit', { r, o, type: at.type, damage: at.a.damage });
    if (o.hp <= 0) { this._credit(o); this.crash(o, r.player ? 'Knocked out' : `${r.name} knocked you out`, o.player ? 10 : 0, 0.7); }
  }
  // A rider kicked into traffic within the last 1.5 s counts for whoever did it
  _credit(o) {
    const r = o.lastHitBy;
    if (!r || this.time - o.lastHitT > 1.5) return;
    r.kos++;
    if (r.player) { this.score += 150; this.emit('ko', { o }); }
  }

  // --- Collisions ------------------------------------------------------------------------------
  _collide(r) {
    if (r.state !== 'ride' || r.gone) return;
    for (const t of this.traffic) {
      const ds = t.s - r.s, dd = Math.abs(t.d - r.d), L = t.len / 2 + RIDER_LEN, W = t.wid / 2 + RIDER_WID;
      if (Math.abs(ds) > L + 3) continue;
      if (Math.abs(ds) < L && dd < W && r.y < t.h * 0.7) {
        if (r.safe > 0) continue;
        const rel = Math.abs(r.v - (t.now ?? t.v) * t.dir);
        t.hit = 1.2;
        if (rel >= CRASH.wobbleSpeed) { this._credit(r); this.crash(r, t.dir < 0 ? 'Head-on with oncoming traffic' : 'Ran into the back of traffic', CRASH.vehicle); return; }
        r.wobble = 0.6; r.v *= 0.7; r.cond -= CRASH.wobbleDamage; r.safe = 0.7;
        if (Math.abs(ds) > t.len / 2) r.v = Math.min(r.v, Math.max(0, (t.now ?? t.v) * t.dir * 0.85)); else r.d = t.d + (Math.sign(r.d - t.d) || 1) * (W + 0.05);
        this.emit('clip', { r });
        if (r.player && r.cond <= 0) this.finish('wrecked');
      } else if (r.player && !t.seen && Math.abs(ds) < 1.5 && dd < W + 0.7 && r.v > 25) { t.seen = true; this.nearMisses++; this.score += 25; this.emit('near'); }
    }
    for (const h of this.road.hazards) if (Math.abs(h.s - r.s) < 0.9 && Math.abs(h.d - r.d) < 0.55 && r.safe <= 0 && r.v > 6 && r.y < 0.6) { this.crash(r, 'Hit a kilometre stone', CRASH.object); return; }
    // Riders jostle rather than overlap
    for (const o of this._all()) {
      if (o === r || o.state !== 'ride' || o.gone || o.id < r.id) continue;
      const ds = Math.abs(o.s - r.s), dd = o.d - r.d;
      if (ds < 1.7 && Math.abs(dd) < 0.72 && Math.abs(o.y - r.y) < 1) { const p = (0.72 - Math.abs(dd)) * 0.5 * (Math.sign(dd) || 1); o.d += p; r.d -= p; }
    }
  }

  // --- AI --------------------------------------------------------------------------------------
  _drive(r, dt, goal) {
    const ai = r.ai, road = this.road, half = road.half(r.s);
    ai.think -= dt;
    if (ai.think <= 0) {
      ai.think = 0.12 + this.rng() * 0.08;
      // Score seven lines across the road against everything about to be there
      let best = -1e9;
      const look = 1.2 + r.grip * 1.1;
      for (let i = -3; i <= 3; i++) {
        const d = (i / 3) * (half - 0.7); let sc = -Math.abs(d - (goal?.d ?? ai.line ?? -half * 0.4)) * (goal ? 1.6 : 0.5) - Math.abs(d - r.d) * 0.35;
        for (const t of this.traffic) {
          const rel = r.v - t.v * t.dir, ds = t.s - r.s;
          if (ds < -t.len / 2 - 2 || rel < 0.5) continue;
          const eta = Math.max(0, ds - t.len / 2 - 1) / rel; if (eta > look + 0.6) continue;
          const gap = Math.abs(t.d - d) - t.wid / 2;
          if (gap < 0.95) sc -= (1.6 - Math.max(0, gap)) * 26 / (0.35 + eta);
          // Do not cut across the nose of something already alongside
          if (eta < 0.35 && (t.d - r.d) * (t.d - d) < 0) sc -= 60;
        }
        for (const h of road.hazards) if (h.s > r.s && h.s - r.s < 40 && Math.abs(h.d - d) < 1) sc -= 10;
        if (!goal) for (const o of this._all()) if (o !== r && o.state === 'ride' && o.s > r.s && o.s - r.s < 9 && Math.abs(o.d - d) < 0.9) sc -= 2.5;
        if (sc > best) { best = sc; ai.d = d; }
      }
      if (goal && best > -30) ai.d = clamp(goal.d, -half + 0.4, half - 0.4);
      if (this.rng() < 0.02) ai.line = (this.rng() * 1.3 - 0.95) * (half - 1);
      ai.panic = best < -40;
    }
    const k = road.curve(r.s + r.v * 0.25), grip = this.wet ? H.wetGrip : 1;
    const drift = (k * r.v * r.v * H.push) / grip;
    r.steer = clamp(((ai.d - r.d) * 2.6 - drift) / (H.lateral * grip * 0.72), -1, 1);
    // Slow for the tightest bend within braking range
    let safe = 1e9;
    for (let a = 0; a < 7; a++) { const kk = Math.abs(road.curve(r.s + 8 + a * r.v * 0.42)); if (kk > 1e-4) safe = Math.min(safe, Math.sqrt((4.3 * grip * grip * (0.88 + r.grip * 0.14)) / (H.push * kk)) + a * r.v * 0.045); }
    const want = Math.min(safe, goal?.v ?? 1e9);
    r.throttle = r.v < want ? 1 : 0; r.brake = r.v > want + 2 ? clamp((r.v - want) / 6, 0.3, 1) : ai.panic ? 0.7 : 0;
  }
  _rival(r, dt) {
    const p = this.player, gap = r.s - p.s;
    // Within 300 m rivals ride their own race; beyond it they ease off or press on by up to 6%
    r.boost = 1 - clamp((Math.abs(gap) - 300) / 600, 0, 1) * 0.06 * Math.sign(gap);
    let goal = null;
    r.ai.next -= dt;
    const mad = (r.grudge || 0) >= 3, prey = p.state === 'ride' && Math.abs(gap) < (mad ? 45 : 14) && !this.over && (this._foes ?? 0) < (this.heat < 3 ? 1 : 2) ? p : null;
    if (prey && (mad || r.ai.next < 0) && r.staggered <= 0 && this.time > 14) {
      this._foes++; // only one rival at a time closes in early on, two from level 3
      const side = Math.sign(r.d - prey.d) || 1, reach = ATTACKS[r.weapon || 'punch'].reach;
      goal = { d: prey.d + side * reach * 0.72, v: clamp(prey.v - gap * 0.9, 8, r.top * 1.04) };
      if (Math.abs(gap) < COMBAT.along && Math.abs(r.d - prey.d) < reach && r.cool <= 0) {
        this.startAttack(r, this.rng() < 0.25 ? 'kick' : 'punch');
        r.cool += lerp(1.9, 0.5, r.aggression) * lerp(2, 0.9, (clamp(this.heat, 1, 5) - 1) / 4);
        r.ai.hits = (r.ai.hits || 0) + 1;
        if (r.ai.hits > 2 + r.aggression * 4 && !mad) { r.ai.hits = 0; r.ai.next = lerp(16, 5, r.aggression) * (0.7 + this.rng() * 0.6); }
      }
    } else if (r.ai.next < 0 && this.rng() < 0.004 * r.aggression) {
      // Half as often, a rival takes a swing at another rival
      const o = this._target(r, 1.7);
      if (o && !o.player) this.startAttack(r, 'punch');
    }
    this._drive(r, dt, goal);
    // Endless: riders left far behind reappear ahead
    if (this.endless && gap < -220 && r.state === 'ride') { r.s = p.s + 320 + this.rng() * 260; r.v = r.top * 0.62; r.hp = r.maxHp; r.d = -2; r.counted = false; r.top = rivalTop(Math.round(this.heat)) * r.pace * KMH * (0.72 + this.rng() * 0.14); if (this.rng() < 0.35) r.weapon = this.rng() < 0.6 ? 'lathi' : 'chain'; }
  }
  _cops(dt) {
    const p = this.player, n = policeCount(Math.floor(this.heat));
    while (this.police.length < n && p.s > 700 + this.police.length * 1500) {
      this.police.push(makeRider({ id: `cop${this.police.length}`, name: 'Officer', cop: true, bike: 'toofan', color: 0xe9e7df, helmet: 0xf4f3ee, s: Math.max(5, p.s - 140), d: -2, v: p.v * 0.9, top: 80, accel: 9, grip: 0.95, hp: 100, ai: { d: -2, think: 0 }, bust: 0 }));
      this.emit('siren');
    }
    for (const c of this.police) {
      if (c.state !== 'ride') { this._down(c, dt); if (c.state === 'ride') c.away = 20; continue; }
      c.away = Math.max(0, (c.away || 0) - dt);
      const near = [...this.riders].filter((r) => !r.gone && !r.finished).sort((a, b) => Math.abs(a.s - c.s) - Math.abs(b.s - c.s))[0] || p;
      const gap = near.s - c.s;
      if (Math.abs(p.s - c.s) > 420) { c.s = Math.max(5, p.s - 200); c.v = p.v; }
      const v = c.away > 0 ? near.v * 0.8 : clamp(near.v + 8 * KMH + gap * 0.05, 9, 78);
      this._drive(c, dt, { d: near.d + (Math.abs(gap) < 12 ? 1.1 : 0), v: Math.abs(gap) < 3 ? near.v : v });
      this._ride(c, dt); this._collide(c); this._fight(c, dt);
      const slow = near.state !== 'ride' || near.v < 20 * KMH, body = near.state !== 'ride' ? near.bodyS : near.s;
      c.bust = !c.away && slow && Math.min(Math.abs(near.s - c.s), Math.abs(body - c.s)) < 6 ? (c.on === near ? c.bust + dt : dt) : 0; c.on = near;
      if (c.bust >= 2) { c.bust = 0; if (near.player) this.finish('busted'); else { near.gone = true; c.away = 6; this.emit('bustedRival', { r: near }); } }
    }
  }
  _all() { return this.police.length ? [...this.riders, ...this.police] : this.riders; }

  // --- Main step -------------------------------------------------------------------------------
  step(dt = STEP) {
    const p = this.player, inp = this.input;
    if (this.countdown > 0) {
      const b = Math.ceil(this.countdown); this.countdown -= dt;
      if (Math.ceil(this.countdown) !== b) this.emit(this.countdown <= 0 ? 'go' : 'count', { n: Math.ceil(this.countdown) });
      p.throttle = inp.throttle; return;
    }
    this.time += dt;
    if (this.over) { p.throttle = 0; p.brake = 0.35; p.steer = clamp((-2 - p.d) * 0.4, -1, 1); }
    else { p.throttle = inp.throttle; p.brake = inp.brake; p.steer = inp.steer; if (inp.punch) this.startAttack(p, 'punch'); if (inp.kick) this.startAttack(p, 'kick'); if (inp.grab) this.grab(p); }
    inp.punch = inp.kick = inp.grab = false;
    this._moveTraffic(dt); this._foes = 0;
    for (const r of this.riders) {
      if (r.gone) continue;
      const before = r.s;
      if (r.state === 'ride') { if (!r.player) this._rival(r, dt); this._ride(r, dt); if (r.state === 'ride') this._collide(r); } else this._down(r, dt);
      this._fight(r, dt);
      if (!r.finished && r.s >= this.length) {
        r.finished = this.riders.filter((o) => o.finished).length + 1; r.finishTime = this.time;
        if (r.player && !this.over) this.finish('finished');
      }
      if (this.endless && !r.player && !r.counted && r.state === 'ride' && r.s < p.s && before < p.s) { r.counted = true; this.passed++; this.score += 50; this.emit('pass', { r }); }
    }
    this._cops(dt); this._traffic();
    const hz = this.road.hazards; while (hz.length && hz[0].s < p.s - 200) hz.shift();
  }
  finish(result) {
    if (this.over) return;
    this.over = { result, place: result === 'finished' ? this.player.finished : 0, time: this.time, distance: this.player.s, kos: this.player.kos, passed: this.passed, near: this.nearMisses, score: Math.floor(this.score + this.player.s) };
    this.emit('over', this.over);
  }
  get position() {
    const p = this.player;
    if (p.finished) return p.finished;
    return 1 + this.riders.filter((r) => !r.player && !r.gone && (r.finished || r.s > p.s)).length;
  }
}
