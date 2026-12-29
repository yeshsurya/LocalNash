# Valley Overwatch — 3D Tactical Sniper

A 3D tactical sniper web browser game built with **Three.js** and **Vite**.

## Features
- **3D Alpine Valley & Fortified Outpost:** Elevated sniper ridge overlooking a guarded valley (`150m–420m`) with watchtowers, barracks, command HQ, animated wind flags, military trucks, and destructible explosive fuel barrels.
- **Realistic Ballistics:** Gravity drop, crosswind drift with gusts, travel time, supersonic tracers, and slow-motion **Bullet Cam** on long-range headshots, barrel detonations, and final eliminations.
- **Tactical Optics & Weapon Handling:** Variable zoom (`4×` / `8×` / `16×`), calibrated mil-dot reticle with windage tree, live laser rangefinder, manual scope zeroing (`100m–400m`), detachable suppressor, breath hold & heart-rate sway, and crouch/prone/stand stances.
- **Enemy AI & Hitboxes:** 10-hostile garrison including 2 High-Value Officers (HVT) and 2 watchtower counter-snipers with pre-shot scope glint; head/torso/limb hitboxes; `Patrol → Suspicious → Combat` AI states.
- **Procedural Web Audio:** Synthesized rifle cracks with valley echoes, suppressed shots, bolt cycling, reloads, wind ambience, heartbeat, hit sounds, and speed-of-sound explosion delays.

## Run Locally
```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Controls
- `WASD` — Move along ridge
- `Mouse` / `Arrow Keys` — Aim
- `RMB` / `F` — Toggle scope
- `Scroll` — Zoom (`4×` / `8×` / `16×`)
- `LMB` — Fire (`Space` skips Bullet Cam)
- `Shift` — Steady breath
- `Q` / `E` — Adjust scope zeroing (`±50m`)
- `C` / `Z` — Crouch / Prone
- `T` — Tag enemy in sight
- `V` — Toggle suppressor
- `R` — Reload
