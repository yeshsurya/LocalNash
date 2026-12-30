# RAILBREAK — Reimagined 3D Endless Rail Runner

A reimagined, Subway Surfers–inspired 3D endless runner built with **Three.js** and **Vite**, featuring a **curved-world vertex shader**, **seamless dynamic biome morphing**, **train-side wall-run saves**, **active pulse hoverboards**, and **daily seeded runs**.

## Features
- **Curved-World 3-Lane Treadmill:** Stationary-Z floating origin with a custom vertex shader that smoothly bends the skyline and tracks into sweeping curves and crests while keeping lane physics rock-solid.
- **4 Seamless Biomes (morphing every 450m):** *Neon Maglev Yard → Solarpunk Viaduct → Bioluminescent Metro → Stormy Skyrail*.
- **Expressive Parkour:** `120ms` input buffering, `90ms` roof-edge coyote time, rooftop maglev surfing via boarding ramps, mid-air fast-fall slam, **train-side Wall-Run saves**, and near-miss style bonuses.
- **Power-Ups & Active Hoverboard:** Pulse Hoverboard (1-hit shield + double jump + shockwave clear), Sky-Glider Jetpack, Coin Magnet, Kinetic Boots (super jump), and 2× Overdrive.
- **Reactive Pursuer Drone:** Surges forward on stumbles; recover cleanly or get zapped on a second stumble.
- **Daily Seeded Mode:** Deterministic daily track seed (`YYYY-MM-DD`) alongside classic Endless mode.

## Run Locally
```bash
npm install
npm run dev
```

Open `http://localhost:5175` in your browser.

## Rendering
Everything is generated in code at load time; there are no downloaded models or textures.
- **PBR surfaces** (`textures.js`): ballast, concrete, steel, facades, train panels and cloth, each with matching colour, normal and roughness maps.
- **Models** (`models.js`, `runnerModel.js`): metro cars, track, catenary, city, obstacles and a jointed runner. Geometry is built once and shared between chunks.
- **Lighting** (`environment.js`): one sky per biome drives the sun, fog and reflections, with rain, wet ground and lightning.
- **Camera** (`post.js`): bloom, speed blur, vignette and grain. Resolution drops automatically when the frame rate does.

Collision sizes and the seeded obstacle layout are independent of the visuals.
