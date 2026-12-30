# Asset credits

Everything here may be used commercially. All third-party assets are CC0 (public domain).

| Asset | Source | Taken from |
| --- | --- | --- |
| Skies: The Sky Is On Fire, Abandoned Tank Farm 02, Winter Lake 01, Dikhololo Night | [Poly Haven](https://polyhaven.com) | npm `aframe-enviropacks` 0.10.0 |
| Ground scans: aerial grass rock, sandstone cracks, rock 05, mossy rock, forest ground 03, bark brown 02 | [Poly Haven](https://polyhaven.com) | npm `aframe-enviropacks` 0.10.0 |
| Snow 003 | [ambientCG](https://ambientcg.com) (formerly CC0 Textures) | npm `aframe-enviropacks` 0.10.0 |
| Large Red Bricks and White Plaster 02 (Rob Tuytel), Concrete Slab Wall (Dimitrios Savva), Clay Plaster (Amal Kumar), oak timber | [Poly Haven](https://polyhaven.com) | npm `fitout-assets` 1.2.0 |
| Rider body, clothes and boots | [MakeHuman](http://www.makehumancommunity.org): Data Collection AB, Joel Palmius, Jonas Hauquier | npm `ara3d-data` 1.4.0 |

Motorcycles, helmet, vehicles, buildings, road furniture and foliage were modelled for this game with the scripts in `tools/`. Asphalt, building facades, water and painted signs are generated in code. All bike, rider and brand names are invented.

## Rebuilding
1. `npm pack` the three packages above and unpack them.
2. `pip install bpy pillow numpy`, then run `build_rider.py`, `build_bikes.py` and `build_world.py` with an output folder. `build_rider.py` needs `ARA_DATA` set to the `assets` folder of `ara3d-data`.
3. `textures.py` packs textures and skies.
4. `pack.mjs` compresses models. It needs `@gltf-transform/core`, `extensions` and `functions`, plus `meshoptimizer` and `sharp`.
