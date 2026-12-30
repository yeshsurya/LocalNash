import * as THREE from 'three';
import { A, loadCore } from './assets.js';
import { Career } from './career.js';
import { BIKES, STEP } from './config.js';
import { Fx } from './fx.js';
import { Input } from './input.js';
import { LOOKS } from './looks.js';
import { PostPipeline } from './post.js';
import { Race } from './race.js';
import { RiderView } from './riderView.js';
import { Road } from './road.js';
import { clamp, hashString, lerp, smooth } from './rng.js';
import { Sky } from './sky.js';
import { Sound } from './audio.js';
import { TRACKS, TRACK_IDS } from './tracks.js';
import { TrafficView } from './trafficView.js';
import { UI } from './ui.js';
import { World } from './world.js';

const canvas = document.getElementById('view');

class Game {
  constructor() {
    this.opts = { shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'auto' };
    try { Object.assign(this.opts, JSON.parse(localStorage.getItem('ghatline_opts'))); } catch { /* defaults */ }
    this.career = new Career(); this.sound = new Sound(); this.input = new Input(document.getElementById('touch')); this.input.onPause = () => (this.state === 'race' ? this.pause() : this.state === 'pause' && this.resume());
    this.state = 'boot'; this.views = new Map(); this.time = 0; this.acc = 0; this.shake = 0; this.fov = 65; this.camP = new THREE.Vector3(); this.look = new THREE.Vector3();
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })); r.setSize(innerWidth, innerHeight, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.info.autoReset = false;
    const low = this.opts.quality === 'low' || (this.opts.quality === 'auto' && this.input.touch);
    this.quality = { high: !low, density: low ? 0.5 : 1, maxRatio: low ? 1.5 : 1.75, mirror: !low };
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.2, 3000); this.rear = new THREE.PerspectiveCamera(38, 4, 0.3, 3000); this.camera.layers.enable(1);
    this.head = new THREE.SpotLight(0xfff1d6, 0, 75, 0.42, 0.7, 1.4); this.scene.add(this.head, this.head.target);
    this.sky = new Sky(this.scene, r); this.sky.sun.shadow.mapSize.setScalar(low ? 1024 : 2048); this.sky.onFlash = () => this.state === 'race' && this.sound.play('thunder');
    this.post = new PostPipeline(r, this.scene, this.camera, this.quality); this.ui = new UI(this);
    addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'race') this.pause(); }); this.resize();
  }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.post.setSize(innerWidth, innerHeight); canvas.style.width = '100%'; canvas.style.height = '100%'; }
  setOpt(k, v) { this.opts[k] = v; try { localStorage.setItem('ghatline_opts', JSON.stringify(this.opts)); } catch { /* ignore */ } if (k === 'quality') { if (this.state === 'race' || this.state === 'pause') this.ui.toast('Applies after the race'); else location.reload(); } }
  daily() { const d = new Date(), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, h = hashString(`ghatline-${key}`); return { key, seed: h, track: TRACK_IDS[h % TRACK_IDS.length] }; }

  async boot() {
    this.ui.screen('load'); await loadCore((k) => this.ui.progress(k * 0.8)); this.fx = new Fx(this.scene);
    const d = this.career.data, id = TRACK_IDS.find((t) => !d.qualified.includes(t)) || 'coast'; await this.setTrack(id); this.ui.booted = true; this.menu(); this.last = performance.now(); requestAnimationFrame((t) => this.frame(t));
  }
  async setTrack(id) {
    if (this.trackId === id) return; this.loading = true; this.ui.progress(0.85, `Riding out to ${TRACKS[id].name}`);
    this.clearViews(); this.world?.dispose(); this.traffic?.dispose(); this.trackId = id; const look = LOOKS[id];
    this.world = new World(this.scene, TRACKS[id], id, look, this.quality); await Promise.all([this.world.load(), this.sky.set(look)]); this.traffic = new TrafficView(this.scene, look); this.ui.progress(1); this.loading = false;
  }
  clearViews() { this.views.forEach((v) => v.dispose()); this.views.clear(); }
  menu() {
    // The menu backdrop is the real track with your bike parked on it
    this.state = 'menu'; this.head.intensity = 0; this.sound.hush(); this.clearViews(); const road = new Road(TRACKS[this.trackId], 7);
    this.show = { id: 'player', player: true, s: 150, d: -3.1, v: 0, vd: 0, lean: 0, y: 0, steer: 0, brake: 0, state: 'ride', staggered: 0, wobble: 0, grabT: 0, top: 50, color: 0xb5121b, helmet: 0xe9e6de, bike: this.career.data.bike };
    this.race = null; this.road = road; this.world.start(road); this.world.update(0, road.at(150), true); this.traffic.update(0, { traffic: [], road }, { s: 0 }, 0); this.showView = new RiderView(this.scene, this.show, this.quality); this.views.set('player', this.showView); this.ui.open();
  }
  showBike(id) { if (this.state === 'menu' && this.showView && this.showView.bikeId !== id) { this.show.bike = id; this.showView.setBike(id); } }

  async start(mode, track) {
    if (this.busy) return; this.busy = true; this.sound.init(); this.mode = mode;
    try {
    if (track !== this.trackId) { this.ui.screen('load'); this.ui.progress(0.1); await new Promise((r) => setTimeout(r, 30)); await this.setTrack(track); }
    this.begin();
    } catch (e) { console.error(e); this.ui.screen('load'); this.ui.progress(0, 'That road could not load. Check your connection, then reload the page.'); } finally { this.busy = false; }
  }
  begin() {
    const d = this.career.data, day = this.daily(), daily = this.mode === 'daily', T = TRACKS[this.trackId];
    this.clearViews(); this.input.clear(); this.input.active = true; this.settled = false; this.over = 0; this.acc = 0;
    this.race = new Race({ track: T, seed: daily ? day.seed : Math.floor(Math.random() * 1e9), level: this.mode === 'career' ? d.level : 1, mode: this.mode, bike: daily ? 'toofan' : d.bike, grudges: this.mode === 'career' ? d.grudges : {} });
    this.road = this.race.road; for (const r of this.race.riders) this.views.set(r.id, new RiderView(this.scene, r, this.quality));
    this.world.start(this.road); const p = this.road.at(this.race.player.s); this.world.update(0, p, true); this.camP.set(p.x - Math.sin(p.h) * 7, p.y + 3, p.z - Math.cos(p.h) * 7); this.yaw = p.h; this.state = 'race'; this.ui.screen(null); document.getElementById('mirror-frame').hidden = !this.quality.mirror; this.last = performance.now();
  }
  pause() { if (this.state !== 'race' || this.race.over) return; this.state = 'pause'; this.sound.hush(); this.ui.screen('pause'); }
  resume() { this.state = 'race'; this.last = performance.now(); this.ui.screen(null); }
  restart() { this.begin(); }
  quit() { this.input.active = false; this.menu(); }

  // --- Events from the simulation ---
  events() {
    const race = this.race, p = race.player, S = this.sound, V = (r) => { const q = this.road.place(r.s, r.d, {}); return new THREE.Vector3(q.x, q.y + 0.6 + r.y, q.z); }, near = (r) => clamp(1 - Math.abs(r.s - p.s) / 60, 0, 1), vel = (r) => new THREE.Vector3(Math.sin(this.yaw) * r.v, 0, Math.cos(this.yaw) * r.v);
    for (const e of race.drain()) switch (e.type) {
      case 'count': S.play('count'); break; case 'go': S.play('go'); break;
      case 'swing': S.play('swing', { near: near(e.r) }); break;
      case 'hit': { S.play('hit', { near: near(e.o), metal: e.type === 'chain' }); const at = V(e.o); at.y += 0.5; this.fx.puff(at, vel(e.o), { r: 0.8, g: 0.75, b: 0.65 }, 3, 0.25, 0.5); if (e.o === p) { this.shake = Math.max(this.shake, 0.35); this.hurt = 0.6; } break; }
      case 'crash': { S.play('crash', { near: near(e.r) }); this.fx.sparks(V(e.r), new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(e.r.crashV), 26); if (e.r === p) { this.shake = 0.9; this.hurt = 0.9; this.ui.toast(e.cause, 2); } else if (near(e.r) > 0.2 && !e.r.cop) this.ui.toast(`${e.r.name} is down`); break; }
      case 'scrape': this.fx.sparks(V(e.r), vel(e.r), 9); S.play('scrape', { near: near(e.r) }); if (e.r === p) this.shake = Math.max(this.shake, 0.2); break;
      case 'clip': if (e.r === p) { S.play('clip'); this.shake = 0.5; } break;
      case 'grab': if (e.r === p) { S.play('grab'); this.ui.toast(`Got ${e.from.name}'s ${e.weapon}`); } break; case 'ko': S.play('ko'); break;
      case 'near': S.play('near'); if (race.endless) this.ui.toast('Near miss +25', 0.8); break; case 'pass': this.ui.toast('+50', 0.6); break;
      case 'jump': if (e.r === p) this.ui.toast('Airborne', 0.8); break; case 'land': if (e.r === p) { S.play('land'); this.shake = Math.max(this.shake, 0.3); } break;
      case 'siren': this.ui.toast('Police on the road'); break; case 'bustedRival': this.ui.toast(`${e.r.name} is busted`); break;
      case 'over': this.over = 0.01; if (e.result === 'finished' && e.place <= 3) S.play('win'); break;
    }
  }
  finish() {
    if (this.settled) return; this.settled = true; const o = this.race.over; this.input.active = false; this.sound.hush();
    if (this.mode === 'career') this.ui.result(o, this.career.settle(o, this.trackId, this.race), this.race); else { const key = this.mode === 'daily' ? this.daily().key : this.trackId; this.ui.result(o, null, this.race, this.career.record(this.mode, key, o.score, o.distance)); }
    this.state = 'result';
  }

  // --- Frame ---
  frame(now) {
    requestAnimationFrame((t) => this.frame(t)); const raw = (now - this.last) / 1000, dt = Math.min(0.05, Math.max(0, raw)); this.last = now;
    if (this.state === 'pause' || this.loading) return; this.time += dt; if (raw < 0.25) this.post.adapt(raw); this.renderer.info.reset();
    if (this.race) this.raceFrame(dt); else this.menuFrame(dt);
  }
  raceFrame(dt) {
    const race = this.race, p = race.player; let alpha = 1;
    if (this.state === 'race' || this.state === 'result') {
      this.acc += dt; while (this.acc >= STEP) { this.input.read(STEP, race.input); if (this.state === 'result') Object.assign(race.input, { throttle: 0, steer: 0, brake: 0 }); this.remember(); race.step(); this.acc -= STEP; this.events(); } alpha = this.acc / STEP;
      if (this.over) { this.over += dt; if (this.over > (race.over.result === 'finished' ? 2.4 : 2.9)) this.finish(); }
    }
    const L0 = LOOKS[this.trackId]; this.head.intensity = L0.lamps > 0.7 ? 55 * L0.lamps * (p.state === 'ride' ? 1 : 0.3) : 0;
    const back = this.blend(alpha), lamps = LOOKS[this.trackId].lamps * 6 + 0.4, view = { s: p.s, lamps };
    for (const c of race.police) if (!this.views.has(c.id)) this.views.set(c.id, new RiderView(this.scene, c, this.quality));
    for (const v of this.views.values()) v.update(dt, this.road, view); this.traffic.update(dt, race, view, this.time);
    const at = this.road.place(p.s, p.d, this._at || (this._at = {})); this.world.update(dt, at); this.effects(dt, at); this.chase(dt, at); { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.head.position.set(at.x + s * 0.9, at.y + 1.0 + p.y, at.z + c * 0.9); this.head.target.position.set(at.x + s * 16, at.y + at.g * 16 - 0.1, at.z + c * 16); }
    const vel = _v.set(Math.sin(this.yaw) * p.v, 0, Math.cos(this.yaw) * p.v); this.sky.update(dt, this.camera, _w.set(at.x + Math.sin(at.h) * 16, at.y, at.z + Math.cos(at.h) * 16), vel, this.time);
    if (this.state === 'race') { this.sound.frame(race, dt, this.trackId, race.wet); this.ui.hud(race, dt, this.sound.rpm ?? p.v / p.top); }
    this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.4); document.getElementById('flash').style.opacity = (this.hurt * 0.8).toFixed(2);
    this.post.render(dt, this.time, smooth(18, 62, p.v) * 0.075 * (this.opts.shake ? 1 : 0.4)); if (this.quality.mirror && this.state === 'race') this.mirror(at); this.restore(back);
  }
  // Draw between simulation steps, so motion is smooth at any refresh rate
  remember() { for (const r of [...this.race._all(), ...this.race.traffic]) { r._s = r.s; r._d = r.d; r._l = r.lean; r._y = r.y; } }
  blend(a) { const out = []; for (const r of [...this.race._all(), ...this.race.traffic]) { out.push([r, r.s, r.d, r.lean, r.y]); if (r._s === undefined || Math.abs(r._s - r.s) > 5) continue; r.s = lerp(r._s, r.s, a); r.d = lerp(r._d, r.d, a); if (r.lean !== undefined) { r.lean = lerp(r._l, r.lean, a); r.y = lerp(r._y, r.y, a); } } return out; }
  restore(b) { for (const [r, s, d, l, y] of b) { r.s = s; r.d = d; r.lean = l; r.y = y; } }

  chase(dt, at) {
    const p = this.race.player, cam = this.camera, down = p.state !== 'ride', k = p.v / 62, sh = this.opts.shake ? 1 : 0; this.yaw = lerp(this.yaw, at.h, 1 - Math.exp(-dt * 9));
    // Lean toward whoever is fighting the player, by half a metre at most
    let foe = 0; for (const r of this.race._all()) if (r !== p && r.state === 'ride' && Math.abs(r.s - p.s) < 5 && Math.abs(r.d - p.d) < 3.2) foe = Math.sign(r.d - p.d) * 0.5; this.foe = lerp(this.foe || 0, foe, 1 - Math.exp(-dt * 3));
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), tall = innerWidth < innerHeight ? 1.5 : 0, dist = (down ? 5.6 : 3.5 + k * 0.5) + tall, up = (down ? 2.5 : 1.72 + p.y * 0.6) + tall * 0.25, sideD = this.foe - p.lean * 0.25;
    let tx = at.x, ty = at.y, tz = at.z; if (down) { const b = this.road.place(p.phase === 'run' || p.phase === 'mount' ? lerp(p.bodyS, p.s, p.runT) : p.bodyS, p.bodyD, this._b || (this._b = {})); tx = (tx + b.x) / 2; ty = (ty + b.y) / 2; tz = (tz + b.z) / 2; }
    const want = _v.set(tx - s * dist - c * sideD, ty + up, tz - c * dist + s * sideD), f = down ? 1 - Math.exp(-dt * 4) : 1 - Math.exp(-dt * 26); if (this.camP.distanceTo(want) > 30) this.camP.copy(want);
    if (down) this.camP.lerp(want, f); else { this.camP.x = lerp(this.camP.x, want.x, 1 - Math.exp(-dt * 40)); this.camP.z = lerp(this.camP.z, want.z, 1 - Math.exp(-dt * 60)); this.camP.y = lerp(this.camP.y, want.y, f); }
    cam.position.copy(this.camP); const g = this.road.at(p.s + 14, this._g || (this._g = {})); this.shake = Math.max(0, this.shake - dt * 1.9); const j = sh * (this.shake * 0.09 + smooth(35, 64, p.v) * 0.006); cam.position.x += (Math.random() - 0.5) * j; cam.position.y += (Math.random() - 0.5) * j;
    const L = down ? _w.set(tx, ty + 0.6, tz) : _w.set(lerp(at.x + s * 10, g.x, 0.35), lerp(at.y, g.y, 0.75) + 1.05, lerp(at.z + c * 10, g.z, 0.35)); this.look.lerp(L, this.look.distanceTo(L) > 40 ? 1 : 1 - Math.exp(-dt * (down ? 5 : 30))); cam.up.set(0, 1, 0); cam.lookAt(this.look); cam.rotateZ(-clamp(p.lean, -1, 1) * 0.178 * sh);
    this.fov = lerp(this.fov, down ? 58 : 65 + smooth(10, 64, p.v) * 20, 1 - Math.exp(-dt * 4)); const fov = innerWidth < innerHeight ? Math.min(96, this.fov * 1.22) : this.fov; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  effects(dt, at) {
    const R = this.road, L = LOOKS[this.trackId]; for (const r of this.race._all()) {
      if (r.gone || r.state !== 'ride' || r.v < 9 || Math.abs(r.s - this.race.player.s) > 70) continue; const off = Math.abs(r.d) > R.half(r.s); if (Math.random() > (off ? 0.75 : L.rain ? 0.6 : 0.0) * dt * 60 * (this.quality.high ? 1 : 0.5)) continue;
      const q = R.place(r.s - 0.8, r.d, this._e || (this._e = {})); _v.set(Math.sin(q.h) * r.v, 0, Math.cos(q.h) * r.v); if (L.rain && !off) this.fx.puff(q, _v, { r: 0.62, g: 0.68, b: 0.72 }, 1, 0.16, 0.075); else this.fx.puff(q, _v, this.trackId === 'pass' ? { r: 0.9, g: 0.93, b: 0.96 } : { r: 0.52, g: 0.42, b: 0.31 }, 1, 0.4, 0.34);
    }
    this.fx.update(dt, this.renderer.domElement.height * 0.75);
  }
  // Rear view: rendered small, then drawn flipped left to right as a real mirror shows it
  mirror(at) {
    const el = (this._mr ??= document.getElementById('mirror-frame')).getBoundingClientRect(); if (!el.width) return;
    const r = this.renderer, c = this.rear, s = Math.sin(this.yaw), k = Math.cos(this.yaw);
    if (!this.mrt) {
      this.mrt = new THREE.WebGLRenderTarget(640, 148, { type: THREE.HalfFloatType, samples: 2 }); this.mcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.mscene = new THREE.Scene();
      const g = new THREE.PlaneGeometry(2, 2); g.attributes.uv.array.set([1, 1, 0, 1, 1, 0, 0, 0]); this.mscene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.mrt.texture, depthTest: false })));
    }
    if ((this.mtick = (this.mtick || 0) + 1) % 2) {
      c.aspect = el.width / el.height; c.updateProjectionMatrix(); c.position.set(at.x + s * 0.4, at.y + 1.9, at.z + k * 0.4); c.lookAt(at.x - s * 20, at.y + 0.9, at.z - k * 20);
      const me = this.views.get('player'), rain = this.sky.rain.visible; me.root.visible = me.man.visible = this.sky.rain.visible = false; r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.mrt); r.render(this.scene, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = true; me.root.visible = me.man.visible = true; this.sky.rain.visible = rain;
    }
    const y = innerHeight - el.bottom, i = 3; r.autoClear = false; r.setViewport(el.left + i, y + i, el.width - i * 2, el.height - i * 2); r.render(this.mscene, this.mcam); r.setViewport(0, 0, innerWidth, innerHeight); r.autoClear = true;
  }
  menuFrame(dt) {
    const r = this.show, a = Math.sin(this.time * 0.13) * 0.55 + 2.35, p = this.road.place(r.s, r.d, {}); this.showView.update(dt, this.road, { s: r.s, lamps: LOOKS[this.trackId].lamps * 6 + 0.4 }); this.world.update(dt, p); this.fx.update(dt, 700);
    const cam = this.camera, n = innerWidth / innerHeight, d = n < 1 ? 5 : 4.6; cam.position.set(p.x + Math.sin(p.h + a) * d, p.y + 1.15, p.z + Math.cos(p.h + a) * d); cam.up.set(0, 1, 0); cam.lookAt(p.x, p.y + (n < 1 ? 0.2 : 0.42), p.z); if (cam.fov !== 48) { cam.fov = 48; cam.updateProjectionMatrix(); }
    this.sky.update(dt, cam, _w.set(p.x, p.y, p.z), _v.set(0, 0, 0), this.time); this.post.render(dt, this.time, 0);
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const game = new Game();
if (import.meta.env.DEV) window.__game = game; // handle for the test harness
game.boot().catch((e) => { console.error(e); document.getElementById('load-text').textContent = 'The game could not load. Check that your browser supports WebGL 2, then reload the page.'; });
export { A, BIKES };
