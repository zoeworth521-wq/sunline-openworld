# sunline-openworld

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/zoeworth521-wq/sunline-openworld/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/zoeworth521-wq/sunline-openworld/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**SUNLINE (v5)** — *Shift the Sunline: Freeze the Sea to Drive, Thaw the Sky to Fly.* An original offline 3D WebGL2 realistic polar open-world expedition game where a live sweeping golden/blue Terminator line physically transforms traversal across 5 biomes:
- **Freeze-Thaw World Rules (`[Q]` / `[Z]` Sunline Shift)**: Polar night freezes Emerald Gorge River & Cape Haven Bay into cracked, translucent, driveable sea-ice highways unlocking 4 Ice-Sea Relics; golden daylight melts ice into shimmering mirror-reflecting water and supercharges 6 Geothermal Updrafts for the Solar Thermal Glider.
- **Living Frontier & Diegetic World**: 4 named Outpost Keepers (`Orin`, `Maren`, `Tova`, `Soren`) with interactive contracts (`[F]`), 3D-projected floating diegetic nameplates & live Iceway status callouts, 3 patrolling Solar Airships, Cape Haven Harbor & Ice-Schooners, and curved stone masonry viaduct arches.
- **Cinema-Grade Offline PBR & Atmosphere**: Baked procedural 256×256 seamless PBR albedo/normal/roughness textures (snow, basalt rock, ashlar masonry, timber), Cook-Torrance GGX shading, 2048px PCF shadows, multi-pass `RGBA16F` HDR post-processing (8-tap Depth SSAO, separable HDR Bloom, 14-sample Screen-Space God Rays & ACES grading), smooth continuous Time-of-Day (`[T]`) & Weather (`[Y]`) transitions, persistent snow/ice tracks & footprints, rigid orthonormal 4-wheel suspension, 300+ spatial colliders & `[V]` recovery winch.

## Controls

- `W A S D` / `Arrow Keys`: Drive brass crawler, climb on foot, or steer Solar Glider
- `Shift`: Solar thruster boost / Sprint climb / Glider surge
- `Q` / `Z`: **Shift Sunline West (Freeze Sea-Ice Roads)** / **East (Thaw Thermal Updrafts)**
- `E` / `G`: Switch between Brass Crawler, On-Foot Climber, and **Solar Thermal Glider**
- `F`: Talk to Outpost Keepers / Ignite Solar Beacons / Recover Ice Relics & Cairns
- `T` / `Y`: Smoothly shift **Time-of-Day** (`Noon → Dusk → Night`) and **Weather** (`Clear → Snow → Blizzard`)
- `M` / `Tab`: Toggle **Freeze-Thaw Biome Atlas** / switch route strategy (**Direct** vs **Thermal**)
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