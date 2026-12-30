import { clamp } from './rng.js';

const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyJ: 'punch', KeyK: 'kick', KeyL: 'grab' };

// Keyboard, gamepad and touch feed one state. On touch the throttle holds itself open.
export class Input {
  constructor(root) {
    this.held = {}; this.edge = {}; this.touch = false; this.steerTouch = 0; this.steer = 0; this.pad = {}; this.onPause = null; this.root = root;
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onPause?.(); return; }
      const k = KEYS[e.code]; if (!k || !this.active) return; e.preventDefault(); if (!this.held[k] && !e.repeat) this.edge[k] = true; this.held[k] = true;
    });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.held[k] = false; });
    addEventListener('blur', () => { this.held = {}; });
    const enable = () => { if (!this.touch) { this.touch = true; document.body.classList.add('touch'); } };
    addEventListener('touchstart', enable, { passive: true, once: true }); if (matchMedia('(pointer: coarse)').matches) enable();

    // Left half: drag anywhere to steer, measured from where the thumb lands
    const zone = root.querySelector('#steer-zone'), knob = root.querySelector('#steer-knob'), base = root.querySelector('#steer-base'); let id = null, x0 = 0;
    const move = (x) => { const span = Math.min(90, innerWidth * 0.12), v = clamp((x - x0) / span, -1, 1); this.steerTouch = Math.sign(v) * Math.abs(v) ** 1.25; knob.style.transform = `translateX(${v * span * 0.62}px)`; };
    zone.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); x0 = e.clientX; base.style.left = `${e.clientX}px`; base.style.top = `${e.clientY}px`; base.classList.add('on'); move(x0); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e.clientX); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.steerTouch = 0; base.classList.remove('on'); knob.style.transform = ''; }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    root.querySelectorAll('[data-act]').forEach((b) => {
      const k = b.dataset.act; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); this.edge[k] = true; this.held[k] = true; navigator.vibrate?.(8); });
      const up = () => { b.classList.remove('on'); this.held[k] = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  read(dt, out) {
    const h = this.held, g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected); let gx = 0, gt = 0, gb = 0;
    if (g) { const b = (i) => g.buttons[i]?.pressed, dz = (v) => (Math.abs(v) < 0.14 ? 0 : v); gx = dz(g.axes[0] || 0) || (b(15) ? 1 : 0) - (b(14) ? 1 : 0); gt = g.buttons[7]?.value || 0; gb = g.buttons[6]?.value || 0; for (const [i, k] of [[2, 'punch'], [1, 'kick'], [3, 'grab']]) { if (b(i) && !this.pad[i]) this.edge[k] = true; this.pad[i] = b(i); } if (b(9) && !this.pad[9]) this.onPause?.(); this.pad[9] = b(9); }
    const want = clamp((h.right ? 1 : 0) - (h.left ? 1 : 0) + gx + this.steerTouch, -1, 1);
    // Keys ramp in; sticks and thumbs are already smooth
    const rate = this.steerTouch || gx ? 22 : want === 0 || Math.sign(want) !== Math.sign(this.steer) ? 13 : 7; this.steer += clamp(want - this.steer, -rate * dt, rate * dt);
    out.brake = Math.max(h.down ? 1 : 0, gb); out.throttle = out.brake > 0.1 ? 0 : Math.max(h.up ? 1 : 0, gt, this.touch && !g ? 1 : 0); out.steer = this.steer;
    for (const k of ['punch', 'kick', 'grab']) { if (this.edge[k]) out[k] = true; this.edge[k] = false; }
  }
  clear() { this.held = {}; this.edge = {}; this.steer = 0; this.steerTouch = 0; }
}
