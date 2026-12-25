# sunline-openworld

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/zoeworth521-wq/sunline-openworld/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/zoeworth521-wq/sunline-openworld/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**SUNLINE (v3)** is an original offline 3D WebGL2 open-world polar expedition game featuring real-time 2048×2048 PCF shadows, procedural PBR surface textures (ashlar masonry, timber clapboard, sculpted sastrugi snow normals, brushed brass, ACES filmic lighting), depth-aware shoreline-foam Fresnel reflective water, 3 patrolling Solar Scout Airships, Cape Haven Harbor & moored Ice-Schooners, an autonomous supply convoy, GPU-instanced pine/birch forests, 4 hearth-lit frontier outposts, and tri-mode traversal (Brass Crawler / On-Foot Climber / Solar Thermal Glider). A razor-sharp golden-sunlight / cobalt-polar-night terminator sweeps across five named biomes; switch between Direct Ridge Sprint and Thermal Oasis Detour route strategies on the relief-shaded Living Biome Atlas and ignite all five Solar Beacons before polar night consumes the coast.

## Controls

- `W A S D` / `Arrow Keys`: Drive brass crawler, traverse on foot, or steer Solar Glider
- `Shift`: Solar thruster boost (crawler) / Sprint climb (foot) / Glider surge
- `E`: Switch seamlessly between driving the brass crawler and exploring on foot
- `G`: Deploy or fold the **Solar Thermal Glider** (ride geothermal updrafts & sunlit thermals)
- `F`: Ignite Solar Beacon / Synchronize Signal Cairn / Refuel at Outpost Campfires
- `M`: Toggle full **Living Biome Atlas** (click landmarks or terrain to reroute)
- `Tab`: Switch route strategy (**Direct Ridge Sprint** vs **Thermal Oasis Detour**)
- `Mouse Drag` / `Wheel`: Orbit horizon camera and adjust zoom · `H` Lights · `R` Restart

## Run it

```sh
node serve.ts
```

Then open `http://localhost:8080` in desktop Chrome. To build the competition dossier locally:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
