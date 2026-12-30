# Ghatline

A browser racing game where you fight other riders down Indian highways and mountain ghats. Built with Three.js and Vite, no server needed.

```bash
npm install
npm run dev      # http://localhost:5177
npm test         # headless checks of the game rules
npm run build    # static site in dist/
```

## Modes
- **Career:** five levels on five roads. Finish in the top 3 on every road to move up. Win money, buy bikes, pay repair bills and police fines.
- **Endless:** ride until you are wrecked or caught. It gets harder every 3 km.
- **Daily:** Endless on a road and seed that change each day, always on the Toofan 350.

## Controls
| Action | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Throttle | W or up | Right trigger | Automatic |
| Brake | S or down | Left trigger | Brake button |
| Steer | A / D or arrows | Left stick | Drag on the left half |
| Punch or swing weapon | J | X | Punch button |
| Kick | K | B | Kick button |
| Grab a weapon | L | Y | Grab button |
| Pause | Esc | Start | Pause button |

Grab works in the first 0.2 seconds of a rival's swing. A kick into traffic is the strongest move in the game.

## Code
| File | What it does |
| --- | --- |
| `config.js`, `tracks.js`, `looks.js` | All tuning numbers, road shapes, light and weather |
| `road.js`, `race.js`, `career.js` | The simulation. No graphics code, so it runs in tests |
| `world.js`, `sky.js` | Terrain, road surface, scenery, skies, rain, water |
| `riderView.js`, `trafficView.js`, `fx.js` | Riders posed with inverse kinematics, vehicles, particles |
| `ui.js`, `input.js`, `audio.js` | Menus and HUD, controls, synthesised sound and music |

Logic runs at a fixed 60 steps per second and drawing blends between steps. Resolution drops automatically if the frame rate does. Options has a Low graphics setting, which phones use by default.

## Assets
See [CREDITS.md](CREDITS.md). Models are built by the Blender scripts in `tools/`; the finished files are in `public/assets`, so you do not need Blender to run or change the game.
