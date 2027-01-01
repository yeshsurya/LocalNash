# SERPENTIS — Photorealistic 3D Snake

A sunlit botanical courtyard edition of classic 2D Snake, built with Three.js, procedural PBR textures, articulated 3D snake geometry, Web Audio sound synthesis, and a translucent glassmorphic HUD.

## Highlights

- **Classic 2D Snake Precision**: Crisp `20 × 20` grid movement with a 2-step turn input buffer, 180° reversal protection, tail-vacancy collision accuracy, progressive speed scaling, and timed bonus Golden Figs every 4 apples.
- **Photorealistic Procedural PBR Rendering**:
  - Procedurally generated height-to-normal reptilian scale textures, weathered garden limestone pavers, mossy stone retaining walls, mottled ruby apple skin, and golden fig skin — zero external texture downloads.
  - Sunlit golden-hour HDRI-style procedural environment lighting (`PMREMGenerator`), soft shadows (`PCFSoftShadowMap`), ACES Filmic tone mapping, subtle selective bloom, and drifting pollen motes.
  - Articulated 3D snake body with anatomical cross-section, iridescent clearcoat scales, digestive eat-pulse wave, sculpted viper head with slit-pupil amber eyes, jaw lunge near food, and flicking forked tongue.
- **Three Camera Modes**:
  - **Cinematic** (default): Elevated 3/4 courtyard perspective keeping the entire grid readable with classic cardinal steering.
  - **Overhead**: Crisp top-down classic perspective with full 3D lighting and shadows.
  - **Follow**: Low-angle chase camera behind the snake's head with intuitive relative Left/Right steering.
- **Procedural Web Audio**: Zero-asset organic sound design for apple bites, scale turns, golden fig chimes, subtle slither ambience, and collisions.

## Controls

| Action | Keys / Input |
| --- | --- |
| Steer | `WASD` or `Arrow Keys` (touch D-pad & swipe supported on mobile) |
| Start / Pause / Resume | `Space` (or `P` / `Esc` to pause, `Enter` to start/restart) |
| Quick Restart | `R` |
| Cycle Camera Mode | `C` |
| Mute / Unmute Audio | `M` |

## Difficulty Modes

- **Classic**: Balanced pace starting at `145 ms/tick`, accelerating down to `72 ms/tick`.
- **Zen**: Unhurried pace starting at `175 ms/tick`, accelerating down to `105 ms/tick`.
- **Viper**: Fast, high-reflex pace starting at `112 ms/tick`, accelerating down to `56 ms/tick`.

## Project Structure

```text
snake-3d/
├── index.html                  # App shell & botanical glassmorphic HUD/overlays
├── package.json                # Vite + Three.js dependencies & scripts
├── src/
│   ├── main.js                 # Entrypoint, Three.js loop, input & module wiring
│   ├── ui.js                   # HUD, overlays, toast & touch controls
│   ├── styles.css              # Editorial botanical glassmorphic styling
│   ├── game/
│   │   ├── constants.js        # Grid dimensions, directions, difficulties, scoring
│   │   ├── snakeEngine.js      # Core 2D Snake simulation & interpolation
│   │   └── audio.js            # Procedural Web Audio synthesizer
│   └── render/
│       ├── textures.js         # Procedural PBR albedo/normal/roughness/bump maps
│       ├── environment.js      # Procedural PMREM lighting, shadows & dust motes
│       ├── arena.js            # 20×20 mossy stone courtyard, walls & ferns
│       ├── snakeMesh.js        # Articulated 3D snake body, head, tongue & effects
│       ├── foodMesh.js         # Sculpted apple, golden fig & eat burst particles
│       └── postfx.js           # Camera controller & EffectComposer bloom pipeline
└── tests/
    └── snakeEngine.test.mjs    # Node built-in unit tests for SnakeEngine
```

## Development

```bash
npm install
npm run dev       # Start Vite dev server on http://localhost:5175
npm run build     # Production build to dist/
npm run preview   # Preview production build on http://localhost:4175
npm test          # Run SnakeEngine unit tests
```
