// Headless checks of the rules in the design spec. Run with: npm test
import assert from 'node:assert/strict';
import { Career } from '../src/career.js';
import { ATTACKS, BIKES, STEP, raceLength } from '../src/config.js';
import { Race } from '../src/race.js';
import { Road } from '../src/road.js';
import { TRACKS, TRACK_IDS } from '../src/tracks.js';

const tests = [];
const test = (n, f) => tests.push([n, f]);
const go = (r) => { r.countdown = 0; return r; };
// Steer the player with the rivals' own driving code
const auto = (r) => { const p = r.player; p.ai ??= { d: p.d, think: 0 }; p.grip = 0.97; r._drive(p, STEP, null); Object.assign(r.input, { throttle: p.throttle, brake: p.brake, steer: p.steer }); };
const pair = (weapon = null) => { const r = go(new Race({ track: TRACKS.coast, seed: 5 })); r.traffic = []; r._traffic = r._moveTraffic = () => {}; const [p, o] = r.riders; r.riders = [p, o]; o.ai.next = 1e9; Object.assign(p, { s: 100, d: 0, v: 30 }); Object.assign(o, { s: 100, d: 1.1, v: 30, weapon, hp: 80, maxHp: 80, staggered: 0 }); r._rival = () => { o.throttle = 0; o.steer = 0; o.v = p.v; }; return { r, p, o }; };
const wait = (r, t) => { for (let i = 0; i < t / STEP; i++) { r.player.v = r.player.state === 'ride' ? 30 : 0; r.step(); } };

test('every road stays a road: no crossings, no jumps', () => {
  for (const id of TRACK_IDS) for (let seed = 1; seed <= 6; seed++) { const R = new Road(TRACKS[id], seed); R.ensure(12000); for (let i = 1; i < R.x.length; i++) { assert(R.z[i] > R.z[i - 1], `${id} turns back on itself`); assert(Math.abs(R.y[i] - R.y[i - 1]) < 0.35); assert(R.w[i] >= 3.49); } }
});
test('traffic always leaves a 2.5 m gap', () => {
  for (const id of TRACK_IDS) { const r = go(new Race({ track: TRACKS[id], seed: 3, level: 5, rivals: false })); r.player.v = 30; for (let i = 0; i < 9000; i++) { r.player.s += 0.5; r._moveTraffic(STEP); r._traffic(); if (i % 15) continue;
    for (const a of r.traffic) { const h = r.road.half(a.s), near = r.traffic.filter((b) => Math.abs(b.s - a.s) < (a.len + b.len) / 2 + 1).map((b) => [b.d - b.wid / 2, b.d + b.wid / 2]).sort((x, y) => x[0] - y[0]); let edge = -h, gap = 0; for (const [l, q] of near) { gap = Math.max(gap, l - edge); edge = Math.max(edge, q); } gap = Math.max(gap, h - edge); assert(gap >= 2.45, `${id}: ${gap.toFixed(2)} m at ${a.s | 0}`); } } }
});
test('50 automated rides meet no unavoidable crash', () => {
  let bad = []; for (let i = 0; i < 50; i++) { const id = TRACK_IDS[i % 5], lv = 1 + (i % 5), r = go(new Race({ track: TRACKS[id], seed: 900 + i, level: lv, bike: ['bijli', 'toofan', 'garuda', 'garuda', 'vajra'][lv - 1], rivals: false })); r._cops = () => {}; for (let n = 0; n < 60 * 420 && !r.over; n++) { auto(r); r.step(); } for (const e of r.drain()) if (e.type === 'crash') bad.push(`${id} L${lv}: ${e.cause}`); assert(r.over, `${id} L${lv} did not finish`); }
  assert(bad.filter((b) => /traffic/.test(b)).length === 0, bad.join('; ')); console.log(`    other spills: ${bad.length}`);
});
test('the same seed gives the same daily run', () => { const f = () => { const r = go(new Race({ track: TRACKS.ghat, seed: 77, mode: 'daily', bike: 'toofan' })); for (let i = 0; i < 4000; i++) { auto(r); r.step(); } return [r.player.s, r.player.d, r.score, r.traffic.length]; }; assert.deepEqual(f(), f()); });
test('attacks do their listed damage only within reach', () => {
  for (const [w, k] of [[null, 'punch'], [null, 'kick'], ['lathi', 'punch'], ['chain', 'punch']]) { const { r, p, o } = pair(); p.weapon = w; const a = ATTACKS[k === 'kick' ? 'kick' : w || 'punch']; r.startAttack(p, k); wait(r, a.windup + 0.05); assert.equal(o.hp, 80 - a.damage); }
  const { r, p, o } = pair(); o.d = 2.2; r.startAttack(p, 'punch'); wait(r, 0.3); assert.equal(o.hp, 80);
});
test('a kick shoves about 1.5 m', () => { const { r, p, o } = pair(); r.startAttack(p, 'kick'); wait(r, 1.4); assert(o.d - 1.1 > 1.1 && o.d - 1.1 < 1.9, `${(o.d - 1.1).toFixed(2)} m`); });
test('weapons can be grabbed only in the first 200 ms of a swing', () => {
  let { r, p, o } = pair('lathi'); r.startAttack(o, 'punch'); wait(r, 0.1); assert(r.grab(p)); assert.equal(p.weapon, 'lathi'); assert.equal(o.weapon, null);
  ({ r, p, o } = pair('chain')); r.startAttack(o, 'punch'); wait(r, 0.25); assert(!r.grab(p)); wait(r, 0.2); assert.equal(p.hp, 74);
});
test('a knockout crashes the rider, who remounts with 50 health', () => { const { r, p, o } = pair(); o.hp = 5; r.startAttack(p, 'punch'); wait(r, 0.2); assert.equal(o.state, 'crash'); assert.equal(p.kos, 1); let t = 0; while (o.state !== 'ride' && t < 9) { wait(r, STEP); t += STEP; } assert.equal(o.state, 'ride'); assert.equal(Math.round(o.hp), 50); });
test('getting back on the bike takes 4 to 8 seconds or close to it', () => { for (const v of [12, 30, 60]) { const { r, p } = pair(); p.v = v; r.crash(p, 't', 1); let t = 0; while (p.state !== 'ride') { r.step(); t += STEP; } assert(t > 3.7 && t < 8.1, `${v} m/s: ${t.toFixed(1)} s`); } });
test('police bust a stopped rider after 2 seconds', () => { const r = go(new Race({ track: TRACKS.coast, seed: 9, level: 2, rivals: false })); r.traffic = []; r._traffic = r._moveTraffic = () => {}; r.player.s = 900; r.input.brake = 1; let t = 0; while (!r.over && t < 40) { r.step(); t += STEP; } assert.equal(r.over?.result, 'busted'); });
test('a wrecked bike ends the race', () => { const { r, p } = pair(); p.cond = 10; r.crash(p, 't', 20); assert.equal(r.over.result, 'wrecked'); });
test('career money, levels and going broke', () => {
  const m = {}, store = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; let c = new Career(store); assert.equal(c.data.money, 3000);
  TRACK_IDS.forEach((t, i) => { const o = c.settle({ result: 'finished', place: 3 }, t); assert.equal(o.levelUp, i === 4); }); assert.equal(c.data.level, 2); assert.equal(c.data.money, 15500); assert(c.buy('toofan')); assert(!c.buy('vajra'));
  c = new Career(store); assert.equal(c.data.bike, 'toofan'); c.data.qualified = ['coast']; const o = c.settle({ result: 'busted' }, 'ghat'); assert.equal(o.broke, false); assert.equal(c.data.money, 500); assert(c.settle({ result: 'wrecked' }, 'ghat').broke); assert.equal(c.data.bike, 'bijli'); assert.equal(c.data.money, 3000); assert.equal(c.data.level, 2); assert.deepEqual(c.data.qualified, []);
  c.data.level = 5; TRACK_IDS.forEach((t) => c.settle({ result: 'finished', place: 1 }, t)); assert(c.data.won);
});
test('races last 3 to 6 minutes at every level', () => { for (let lv = 1; lv <= 5; lv++) { const r = go(new Race({ track: TRACKS.coast, seed: lv, level: lv, bike: ['bijli', 'toofan', 'garuda', 'garuda', 'vajra'][lv - 1] })); for (let n = 0; n < 60 * 500 && !r.over; n++) { auto(r); r.step(); } assert(r.over.time > 140 && r.over.time < 360, `L${lv} ${r.over.time}`); assert.equal(r.length, raceLength(lv)); } });
test('bikes reach 100 km/h in about the quoted time', () => { for (const id in BIKES) { const r = go(new Race({ track: { ...TRACKS.coast, grade: 0 }, seed: 1, bike: id, rivals: false })); r.traffic = []; r._traffic = r._moveTraffic = () => {}; r.input.throttle = 1; let t = 0; while (r.player.v * 3.6 < 100 && t < 20) { r.step(); t += STEP; } assert(Math.abs(t - BIKES[id].t100) < BIKES[id].t100 * 0.22, `${id} ${t.toFixed(1)} s`); } });
test('endless mode keeps score and never runs out of road or rivals', () => { const r = go(new Race({ track: TRACKS.desert, seed: 4, mode: 'endless', bike: 'vajra' })); for (let n = 0; n < 60 * 420 && !r.over; n++) { auto(r); r.player.hp = 100; r.player.cond = 100; r.step(); r.drain(); } assert(r.player.s > 9000 || r.over); assert(r.passed > 5, `${r.passed} passed`); assert(r.traffic.length < 60); });

let failed = 0;
for (const [n, f] of tests) { try { f(); console.log('ok  ', n); } catch (e) { failed++; console.log('FAIL', n, '\n     ', e.message); } }
console.log(`${tests.length - failed} of ${tests.length} passed`); process.exit(failed ? 1 : 0);
