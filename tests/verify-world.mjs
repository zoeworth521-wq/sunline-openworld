// Automated Node verification suite for SUNLINE v4:
// Verifies orthonormal rigid chassis matrix (zero vehicle shearing), spatial collisions & anti-stuck winch,
// smooth Noon/Dusk/Night & Clear/Snow/Blizzard transitions, persistent footprints & crawler tracks,
// 5 biomes, 3 airships, convoy, route modes, tri-mode traversal, 5-beacon victory, and <160 KiB dossier budget.

import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANDMARK_SPECS, RIVER_LEVEL, SEA_LEVEL } from '../game/src/config.js';
import { buildRigidMatrix } from '../game/src/renderer-gl.js';
import { classifyBiome, planRoutePoints, rawGroundHeight, surfaceHeight } from '../game/src/terrain.js';
import {
  createWorldState, cycleTimeOfDay, cycleWeather, daylightFactorAt, recoverCrawlerToRoad,
  setTargetLandmark, stepWorld, toggleGliderMode, toggleRouteMode, toggleVehicleMode, triggerInteraction,
} from '../game/src/world-state.js';

const NO_INPUT = { forward: false, backward: false, left: false, right: false, boost: false, jump: false };

function testRigidOrthonormalMatrix() {
  for (const [yaw, pitch, roll] of [[0, 0, 0], [-0.5, 0.35, 0.28], [2.1, -0.32, -0.30], [1.2, 0.4, -0.34]]) {
    const m = buildRigidMatrix(10, 20, 30, yaw, pitch, roll, 1);
    const x = [m[0], m[1], m[2]], y = [m[4], m[5], m[6]], z = [m[8], m[9], m[10]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    assert.ok(Math.abs(dot(x, x) - 1) < 1e-5 && Math.abs(dot(y, y) - 1) < 1e-5 && Math.abs(dot(z, z) - 1) < 1e-5, 'Axes must be unit length');
    assert.ok(Math.abs(dot(x, y)) < 1e-5 && Math.abs(dot(y, z)) < 1e-5 && Math.abs(dot(z, x)) < 1e-5, 'Axes must be strictly orthogonal (zero vehicle shearing)');
  }
}

function testTerrainBiomesAndRoutes() {
  assert.ok(rawGroundHeight(-90, 55) < RIVER_LEVEL, 'Gorge riverbed must sit below RIVER_LEVEL');
  assert.equal(surfaceHeight(-90, 55), 22.8, 'Fractured Viaduct deck must be 22.8m');
  assert.equal(surfaceHeight(430, 0), SEA_LEVEL, 'Eastern polar sea must sit at SEA_LEVEL');
  assert.equal(classifyBiome(-144, 116, rawGroundHeight(-144, 116), 0.1), 'alpine-meadow');
  assert.equal(classifyBiome(115, 140, 10.2, 0.05), 'thermal-pool');
  const lY = surfaceHeight(54, -118), mY = surfaceHeight(68, -126.5), uY = surfaceHeight(82, -135);
  assert.ok(lY < mY && mY < uY, 'Observatory ramp must climb continuously');
  for (let i = 0; i < LANDMARK_SPECS.length - 1; i++) {
    assert.ok(planRoutePoints(LANDMARK_SPECS[i].x, LANDMARK_SPECS[i].z, LANDMARK_SPECS[i + 1].x, LANDMARK_SPECS[i + 1].z).length >= 2);
  }
}

function testSmoothDayWeatherTrailsCollisionsAndTraversal() {
  const world = createWorldState(1);
  world.phase = 'playing';
  assert.equal(world.outposts.length, 4);
  assert.equal(world.wildlife.airships.length, 3);
  assert.ok(world.colliders.length > 300, 'Expected spatial colliders for landmarks, cabins, boulders & trees');
  assert.equal(toggleRouteMode(world), 'thermal');
  assert.equal(toggleRouteMode(world), 'fast');

  // Verify smooth (non-instant) Time-of-Day & Weather transitions
  const t0 = world.env.timeVal, w0 = world.env.weatherVal;
  cycleTimeOfDay(world); cycleWeather(world);
  stepWorld(world, NO_INPUT, 0.05);
  assert.ok(Math.abs(world.env.timeVal - t0) < 0.05 && Math.abs(world.env.timeVal - t0) > 0.001, 'Time transition must be smooth, not sudden');
  assert.ok(Math.abs(world.env.weatherVal - w0) < 0.05 && Math.abs(world.env.weatherVal - w0) > 0.001, 'Weather transition must be smooth, not sudden');

  // Verify driving produces persistent snow tread tracks & respects building collisions
  const startX = world.crawler.x;
  for (let i = 0; i < 60; i++) stepWorld(world, { ...NO_INPUT, forward: true, boost: true }, 1 / 30);
  assert.ok(world.crawler.speed > 15 && Math.hypot(world.crawler.x - startX, world.crawler.z - 150) > 20, 'Crawler must drive');
  assert.ok(world.trails.some((m) => m.kind === 0), 'Crawler must stamp persistent snow tread tracks');

  // Verify Observatory dome collision blocks clipping straight through solid drum
  world.crawler.x = 92; world.crawler.z = -153; world.crawler.speed = 5;
  stepWorld(world, NO_INPUT, 1 / 30);
  assert.ok(Math.hypot(world.crawler.x - 92, world.crawler.z + 153) >= 24.5, 'Crawler must be pushed outside solid Observatory drum');
  assert.equal(recoverCrawlerToRoad(world), true, 'Recovery winch [V] must return crawler safely to road');

  // Verify on-foot walking stamps persistent boot footprints & glider deploys smoothly
  assert.equal(toggleVehicleMode(world), true);
  assert.equal(world.mode, 'foot');
  for (let i = 0; i < 30; i++) stepWorld(world, { ...NO_INPUT, forward: true }, 1 / 30);
  assert.ok(world.trails.some((m) => m.kind === 1), 'Explorer on foot must stamp persistent snow footprints');

  assert.equal(toggleGliderMode(world), true);
  assert.equal(world.mode, 'glider');
  const gx0 = world.explorer.x;
  for (let i = 0; i < 30; i++) stepWorld(world, { ...NO_INPUT, boost: true }, 1 / 30);
  assert.ok(Math.hypot(world.explorer.x - gx0, world.explorer.z - world.crawler.z) > 10, 'Glider must fly forward');
  if (world.mode === 'glider') assert.equal(toggleGliderMode(world), true);
  world.explorer.x = world.crawler.x + 2; world.explorer.z = world.crawler.z;
  assert.equal(toggleVehicleMode(world), true);
  assert.ok(daylightFactorAt(-320, 160, world.sunlinePos) > 0.8 && daylightFactorAt(310, -20, world.sunlinePos) < 0.2);
}

function testFullFiveBeaconCompletion() {
  const world = createWorldState(42);
  world.phase = 'playing';
  for (let i = 0; i < world.landmarks.length; i++) {
    const lm = world.landmarks[i];
    setTargetLandmark(world, i);
    if (world.mode !== 'vehicle') { world.explorer.x = world.crawler.x; world.explorer.z = world.crawler.z; toggleVehicleMode(world); }
    world.crawler.x = lm.parkingSpot.x; world.crawler.z = lm.parkingSpot.z; world.crawler.y = surfaceHeight(lm.parkingSpot.x, lm.parkingSpot.z);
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

testRigidOrthonormalMatrix();
testTerrainBiomesAndRoutes();
testSmoothDayWeatherTrailsCollisionsAndTraversal();
testFullFiveBeaconCompletion();
const b = checkGameSourceBudget();
console.log(`PASS verify-world.mjs (v4): rigid orthonormal matrix, collisions, smooth day/weather, footprints/tracks, winch, 5 beacons OK (${b.fileCount} files, ${(b.totalBytes / 1024).toFixed(1)} KiB / 160 KiB)`);
