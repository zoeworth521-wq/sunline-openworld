# sunline-openworld

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/zoeworth521-wq/sunline-openworld/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/zoeworth521-wq/sunline-openworld/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**SUNLINE (v4)** is an original offline 3D WebGL2 realistic polar open-world expedition game featuring baked procedural 256×256 PBR albedo/normal/roughness textures (snow, basalt rock, ashlar masonry, weathered timber), Cook-Torrance GGX shading, 2048×2048 PCF shadows, a multi-pass HDR post-processing pipeline (8-tap Depth SSAO contact shadows, separable HDR Bloom, 14-sample Screen-Space God Rays & ACES filmic grading), smooth continuous Time-of-Day (`Noon → Dusk → Night`) and Weather (`Clear → Light Snow → Polar Blizzard`) transitions, persistent snow footprints & chevron crawler tread decals, rigid orthonormal 4-wheel suspension with spatial sliding collisions and recovery winch, 3 patrolling Solar Airships, Cape Haven Harbor & Ice-Schooners, and tri-mode traversal (Brass Crawler / On-Foot Climber / Solar Thermal Glider).

## Controls

- `W A S D` / `Arrow Keys`: Drive brass crawler, traverse on foot, or steer Solar Glider
- `Shift`: Solar thruster boost (crawler) / Sprint climb (foot) / Glider surge
- `E`: Switch seamlessly between driving the brass crawler and exploring on foot
- `G`: Deploy or fold the **Solar Thermal Glider** (ride geothermal updrafts & sunlit thermals)
- `T` / `Y`: Smoothly transition **Time-of-Day** (`Noon → Dusk → Night`) and **Weather** (`Clear → Snow → Blizzard`)
- `F`: Ignite Solar Beacon / Synchronize Signal Cairn (upgrades torque & glider lift)
- `M` / `Tab`: Toggle **Living Biome Atlas** / switch route strategy (**Direct Sprint** vs **Thermal Detour**)
- `V`: Recovery Winch to nearest road · `H` Searchlights · `R` Restart · `Mouse Drag/Wheel` Camera Orbit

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
