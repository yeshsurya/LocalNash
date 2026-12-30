import { mulberry32, clamp, lerp, smooth, noise2 } from './rng.js';

// A road is sampled every DS metres of its centre line and grows on demand.
// `s` is distance along it; `d` is metres right of centre. India drives on the left: d < 0.
export const DS = 2;

export class Road {
  constructor(track, seed) {
    this.track = track;
    this.rng = mulberry32((track.seed * 7919) ^ seed);
    this.x = [0]; this.z = [0]; this.y = [track.base]; this.h = [0]; this.k = [0]; this.g = [0]; this.w = [track.width / 2];
    this.hazards = []; // solid roadside objects {s, d, type}
    this.nextHazard = 320;
    this.dir = this.rng() < 0.5 ? 1 : -1;
    this._straight(260);
    this.ensure(1200);
  }

  get length() { return (this.x.length - 1) * DS; }

  ensure(s) {
    while (this.length < s) {
      const t = this.track, r = this.rng, h = this.h[this.h.length - 1];
      // Bends alternate, and always turn back before the road could cross itself
      this.dir = Math.abs(h) > t.maxHeading * 0.45 ? -Math.sign(h) : r() < 0.72 ? -this.dir : this.dir;
      const radius = lerp(t.radius[0], t.radius[1], r() ** 1.4);
      let len = lerp(t.bend[0], t.bend[1], r());
      const room = t.maxHeading - this.dir * h; // heading still available
      len = Math.min(len, room * radius * 1.25);
      if (len > 24) this._bend(len, this.dir / radius);
      this._straight(lerp(t.straight[0], t.straight[1], r() ** 1.3));
    }
  }

  _straight(len) { this._add(len, () => 0); }
  _bend(len, k) { this._add(len, (u) => k * Math.min(smooth(0, 0.3, u), smooth(1, 0.7, u) || smooth(0, 0.3, 1 - u))); }

  _add(len, curve) {
    const n = Math.max(4, Math.round(len / DS)), t = this.track;
    for (let i = 1; i <= n; i++) {
      const j = this.x.length - 1, s = (j + 1) * DS;
      const k = curve(i / n), h = this.h[j] + k * DS, mid = this.h[j] + (k * DS) / 2;
      // Grade follows smooth noise, pulled back toward the base altitude
      const roll = noise2(s / (t.crest ? 150 : 260), t.seed) * 2 - 1;
      const home = clamp((t.base - this.y[j]) / 260, -0.03, 0.03);
      const g = s < 160 ? 0 : (roll * t.grade * 1.5 + home) * smooth(160, 420, s);
      this.h.push(h); this.k.push(k); this.g.push(g);
      this.x.push(this.x[j] + Math.sin(mid) * DS); this.z.push(this.z[j] + Math.cos(mid) * DS); this.y.push(this.y[j] + g * DS);
      const nar = t.narrow ? smooth(0.42, 0.6, noise2(s / 420, 91.5)) * smooth(300, 700, s) : 0;
      this.w.push(lerp(t.width, t.narrow || t.width, nar) / 2);
      if (s >= this.nextHazard) {
        const side = this.rng() < 0.5 ? -1 : 1;
        this.hazards.push({ s, d: side * (this.w[j] + 1.25), type: 'kmstone' });
        this.nextHazard = s + 1000 / (1.5 + this.rng() * 2);
      }
    }
  }

  // Interpolated frame at s: position, heading, curvature (+ = left), grade, half width
  at(s, o = {}) {
    this.ensure(s + 40);
    const f = Math.max(0, s) / DS, i = Math.floor(f), t = f - i, L = (a) => a[i] + (a[i + 1] - a[i]) * t;
    o.x = L(this.x); o.y = L(this.y); o.z = L(this.z); o.h = L(this.h); o.k = L(this.k); o.g = L(this.g); o.w = L(this.w);
    return o;
  }
  curve(s) { const i = Math.floor(Math.max(0, s) / DS); this.ensure(s + 40); return this.k[i]; }
  half(s) { const i = Math.floor(Math.max(0, s) / DS); this.ensure(s + 40); return this.w[i]; }
  // World position of (s, d); right of travel is (-cos h, sin h)
  place(s, d, o = {}) { this.at(s, o); o.x -= Math.cos(o.h) * d; o.z += Math.sin(o.h) * d; return o; }
  // Vertical curvature: negative over a crest
  crest(s) { return (this.at(s + 8).g - this.at(Math.max(0, s - 8)).g) / 16; }
}
