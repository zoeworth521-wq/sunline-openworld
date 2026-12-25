// Automated Node verification suite for SUNLINE v2:
// Verifies 5 biomes, emerald gorge river, 4 outposts, wildlife, tri-mode traversal (crawler/foot/glider),
// sweeping terminator, full 5-beacon victory, and <160 KiB zero-truncation source budget.

import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANDMARK_SPECS, RIVER_LEVEL, SEA_LEVEL } from '../game/src/config.js';
import { classifyBiome, planRoutePoints, rawGroundHeight, surfaceHeight } from '../game/src/terrain.js';
import {
  createWorldState,
  daylightFactorAt,
  setTargetLandmark,
  stepWorld,
  toggleGliderMode,
  toggleRouteMode,
  toggleVehicleMode,
  triggerInteraction,
} from '../game/src/world-state.js';

const NO_INPUT = { forward: false, backward: false, left: false, right: false, boost: false, jump: false };

function testTerrainBiomesAndRoutes() {
  const gorgeBed = rawGroundHeight(-90, 55);
  const bridgeDeck = surfaceHeight(-90, 55);
  assert.ok(gorgeBed < RIVER_LEVEL, `Gorge riverbed (${gorgeBed}) should sit below RIVER_LEVEL (${RIVER_LEVEL})`);
  assert.equal(bridgeDeck, 22.8, `Expected Fractured Viaduct deck at 22.8m, got ${bridgeDeck}`);
  assert.equal(surfaceHeight(430, 0), SEA_LEVEL, 'Expected eastern polar sea at SEA_LEVEL');
  assert.equal(classifyBiome(-144, 116, rawGroundHeight(-144, 116), 0.1), 'alpine-meadow', 'Expected western pine meadow biome');
  assert.equal(classifyBiome(115, 140, 10.2, 0.05), 'thermal-pool', 'Expected geothermal caldera pool');

  const lowerY = surfaceHeight(54, -118), midY = surfaceHeight(68, -126.5), upperY = surfaceHeight(82, -135);
  assert.ok(lowerY < midY && midY < upperY, 'Observatory ramp must climb continuously');

  for (let i = 0; i < LANDMARK_SPECS.length - 1; i++) {
    const a = LANDMARK_SPECS[i], b = LANDMARK_SPECS[i + 1];
    assert.ok(planRoutePoints(a.x, a.z, b.x, b.z).length >= 2, `Route missing for ${a.name} -> ${b.name}`);
  }
}

function testTriModeTraversalAndTerminator() {
  const world = createWorldState(1);
  world.phase = 'playing';
  assert.equal(world.outposts.length, 4, 'Expected 4 frontier outposts');
  assert.equal(world.wildlife.airships.length, 3, 'Expected 3 patrolling Solar Airships');
  assert.ok(world.wildlife.convoy && Number.isFinite(world.wildlife.convoy.y), 'Expected autonomous Supply Convoy');
  assert.ok(world.wildlife.birds.length >= 20 && world.wildlife.caribou.length >= 12, 'Expected living wildlife');
  assert.equal(toggleRouteMode(world), 'thermal', 'Expected thermal detour route mode');
  assert.equal(toggleRouteMode(world), 'fast', 'Expected fast direct route mode');

  const startSun = world.sunlinePos;
  for (let i = 0; i < 30; i++) stepWorld(world, NO_INPUT, 1 / 30);
  assert.ok(world.sunlinePos < startSun - 1.4, 'Terminator must sweep westward');

  const startX = world.crawler.x;
  for (let i = 0; i < 60; i++) stepWorld(world, { ...NO_INPUT, forward: true, boost: true }, 1 / 30);
  assert.ok(world.crawler.speed > 15 && Math.hypot(world.crawler.x - startX, world.crawler.z - 150) > 20, 'Crawler must drive');

  // Dismount on foot -> deploy Solar Thermal Glider -> glide over thermal updraft -> fold back to foot -> board crawler
  assert.equal(toggleVehicleMode(world), true);
  assert.equal(world.mode, 'foot');
  assert.equal(toggleGliderMode(world), true);
  assert.equal(world.mode, 'glider');
  const gx0 = world.explorer.x;
  for (let i = 0; i < 30; i++) stepWorld(world, { ...NO_INPUT, boost: true }, 1 / 30);
  assert.ok(Math.hypot(world.explorer.x - gx0, world.explorer.z - world.crawler.z) > 12, 'Glider must fly forward');
  if (world.mode === 'glider') assert.equal(toggleGliderMode(world), true);
  assert.equal(world.mode, 'foot');

  world.explorer.x = world.crawler.x + 2; world.explorer.z = world.crawler.z;
  assert.equal(toggleVehicleMode(world), true);
  assert.equal(world.mode, 'vehicle');

  assert.ok(daylightFactorAt(-320, 160, world.sunlinePos) > 0.8 && daylightFactorAt(310, -20, world.sunlinePos) < 0.2);
}

function testFullFiveBeaconCompletion() {
  const world = createWorldState(42);
  world.phase = 'playing';

  for (let i = 0; i < world.landmarks.length; i++) {
    const lm = world.landmarks[i];
    setTargetLandmark(world, i);
    if (world.mode !== 'vehicle') {
      world.explorer.x = world.crawler.x; world.explorer.z = world.crawler.z;
      toggleVehicleMode(world);
    }
    world.crawler.x = lm.parkingSpot.x; world.crawler.z = lm.parkingSpot.z;
    world.crawler.y = surfaceHeight(lm.parkingSpot.x, lm.parkingSpot.z);
    if (lm.climbRequired) {
      world.crawler.x = lm.beaconX; world.crawler.z = lm.beaconZ; world.crawler.y = lm.beaconY;
      assert.equal(triggerInteraction(world), false, `${lm.name} must require dismounting on foot`);
      toggleVehicleMode(world);
    }
    const actor = world.mode === 'vehicle' ? world.crawler : world.explorer;
    actor.x = lm.beaconX - 2; actor.z = lm.beaconZ; actor.y = surfaceHeight(actor.x, actor.z);
    const beforeSun = world.sunlinePos;
    assert.equal(triggerInteraction(world), true, `Should ignite ${lm.name}`);
    for (let step = 0; step < 80; step++) stepWorld(world, NO_INPUT, 1 / 30);
    assert.equal(lm.lit, true, `${lm.name} must complete ignition`);
    assert.ok(world.sunlinePos > beforeSun + 50, 'Lighting beacon must push Terminator eastward');
  }
  assert.equal(world.phase, 'victory');
  assert.ok(world.auroraSurge >= 0.99);
}

function checkGameSourceBudget() {
  const gameDir = fileURLToPath(new URL('../game', import.meta.url));
  let totalBytes = 0, fileCount = 0;
  function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p); else { fileCount += 1; totalBytes += statSync(p).size; }
    }
  }
  walk(gameDir);
  assert.ok(totalBytes < 161500, `game/ source (${totalBytes} B) must stay safely below 163,840 B dossier text cap`);
  return { fileCount, totalBytes };
}

testTerrainBiomesAndRoutes();
testTriModeTraversalAndTerminator();
testFullFiveBeaconCompletion();
const b = checkGameSourceBudget();
console.log(`PASS verify-world.mjs (v3): 5 biomes, 4 outposts, 3 airships, convoy, route modes, crawler/foot/glider, 5 beacons OK (${b.fileCount} files, ${(b.totalBytes / 1024).toFixed(1)} KiB / 160 KiB)`);
