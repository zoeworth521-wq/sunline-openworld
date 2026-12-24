// Automated Node verification suite for SUNLINE open-world simulation, terrain, routes, and 5-beacon completion.

import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANDMARK_SPECS, SEA_LEVEL } from '../game/src/config.js';
import { planRoutePoints, rawGroundHeight, surfaceHeight } from '../game/src/terrain.js';
import {
  createWorldState,
  daylightFactorAt,
  setTargetLandmark,
  stepWorld,
  toggleVehicleMode,
  triggerInteraction,
} from '../game/src/world-state.js';

const NO_INPUT = { forward: false, backward: false, left: false, right: false, boost: false, jump: false };

function testTerrainAndRoutes() {
  // Verify Fractured Viaduct bridge deck spans high above the carved glacial gorge
  const gorgeFloor = rawGroundHeight(-90, 55);
  const bridgeDeck = surfaceHeight(-90, 55);
  assert.ok(gorgeFloor < 10, `Expected glacial gorge floor < 10m, got ${gorgeFloor}`);
  assert.equal(bridgeDeck, 22.8, `Expected viaduct deck at 22.8m, got ${bridgeDeck}`);

  // Verify eastern polar sea reaches sea level
  assert.equal(surfaceHeight(430, 0), SEA_LEVEL, 'Expected eastern sea ice at SEA_LEVEL');

  // Verify Frozen Observatory staging terrace climbs smoothly up to upper summit terrace
  const lowerY = surfaceHeight(54, -118);
  const midY = surfaceHeight(68, -126.5);
  const upperY = surfaceHeight(82, -135);
  assert.ok(lowerY < midY && midY < upperY, `Expected rising Observatory ramp (${lowerY} < ${midY} < ${upperY})`);

  // Verify route planner connects all 5 landmarks cleanly
  for (let i = 0; i < LANDMARK_SPECS.length - 1; i++) {
    const a = LANDMARK_SPECS[i];
    const b = LANDMARK_SPECS[i + 1];
    const pts = planRoutePoints(a.x, a.z, b.x, b.z);
    assert.ok(pts.length >= 2, `Expected route from ${a.name} to ${b.name}`);
  }
}

function testVehicleFootSwitchAndTerminator() {
  const world = createWorldState(1);
  world.phase = 'playing';
  const startSunline = world.sunlinePos;
  const startX = world.crawler.x;

  // Verify idle terminator sweeps westward over 1 second
  for (let i = 0; i < 30; i++) {
    stepWorld(world, NO_INPUT, 1 / 30);
  }
  assert.ok(world.sunlinePos < startSunline - 1.5, 'Terminator sunline must sweep westward over time');

  // Drive brass crawler forward with boost for 2 seconds
  for (let i = 0; i < 60; i++) {
    stepWorld(world, { ...NO_INPUT, forward: true, boost: true }, 1 / 30);
  }
  assert.ok(world.crawler.speed > 15, `Crawler should accelerate, got speed=${world.crawler.speed}`);
  assert.ok(Math.hypot(world.crawler.x - startX, world.crawler.z - 150) > 20, 'Crawler should travel across terrain');

  // Dismount on foot and walk
  assert.equal(toggleVehicleMode(world), true, 'Should dismount from crawler cleanly');
  assert.equal(world.mode, 'foot');
  const footX = world.explorer.x;
  for (let i = 0; i < 20; i++) {
    stepWorld(world, { ...NO_INPUT, forward: true }, 1 / 30);
  }
  assert.ok(Math.hypot(world.explorer.x - footX, world.explorer.z - world.crawler.z) > 2, 'Explorer should move on foot');

  // Re-board crawler
  assert.equal(toggleVehicleMode(world), true, 'Should re-board nearby crawler cleanly');
  assert.equal(world.mode, 'vehicle');

  // Verify thermal drop in polar night vs warm recharge in daylight
  const dayFactor = daylightFactorAt(-320, 160, world.sunlinePos);
  const nightFactor = daylightFactorAt(310, -20, world.sunlinePos);
  assert.ok(dayFactor > 0.8 && nightFactor < 0.2, `Expected strong day/night split (${dayFactor} vs ${nightFactor})`);
}

function testFullFiveBeaconCompletion() {
  const world = createWorldState(42);
  world.phase = 'playing';

  for (let i = 0; i < world.landmarks.length; i++) {
    const lm = world.landmarks[i];
    setTargetLandmark(world, i);

    // Park near landmark and dismount if climbing is required
    if (world.mode === 'foot') {
      world.explorer.x = world.crawler.x;
      world.explorer.z = world.crawler.z;
      toggleVehicleMode(world);
    }
    world.crawler.x = lm.parkingSpot.x;
    world.crawler.z = lm.parkingSpot.z;
    world.crawler.y = surfaceHeight(lm.parkingSpot.x, lm.parkingSpot.z);

    if (lm.climbRequired) {
      // Attempting to ignite a climbable beacon in vehicle should refuse
      world.crawler.x = lm.beaconX;
      world.crawler.z = lm.beaconZ;
      world.crawler.y = lm.beaconY;
      assert.equal(triggerInteraction(world), false, `${lm.name} should require dismounting on foot`);
      toggleVehicleMode(world);
    }

    const actor = world.mode === 'vehicle' ? world.crawler : world.explorer;
    actor.x = lm.beaconX - 2;
    actor.z = lm.beaconZ;
    actor.y = surfaceHeight(actor.x, actor.z);

    const beforeSunline = world.sunlinePos;
    assert.equal(triggerInteraction(world), true, `Should begin igniting ${lm.name}`);
    assert.equal(lm.igniting, true);

    // Step simulation until ignition completes (~2.0s)
    for (let step = 0; step < 80; step++) {
      stepWorld(world, NO_INPUT, 1 / 30);
    }
    assert.equal(lm.lit, true, `${lm.name} beacon must complete ignition`);
    assert.equal(world.beaconsLit, i + 1);
    assert.ok(world.sunlinePos > beforeSunline + 50, 'Igniting a Solar Beacon must push the Terminator eastward');
  }

  assert.equal(world.phase, 'victory', 'Lighting all 5 Solar Beacons must trigger victory climax');
  assert.ok(world.auroraSurge >= 0.99, 'Victory must ignite polar aurora surge');
}

function checkGameSourceBudget() {
  const gameDir = fileURLToPath(new URL('../game', import.meta.url));
  let totalBytes = 0;
  let fileCount = 0;

  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        fileCount += 1;
        totalBytes += statSync(full).size;
      }
    }
  }
  walk(gameDir);
  assert.ok(totalBytes < 163840, `game/ source (${totalBytes} B) must stay below 163,840 B text cap`);
  return { fileCount, totalBytes };
}

testTerrainAndRoutes();
testVehicleFootSwitchAndTerminator();
testFullFiveBeaconCompletion();
const budget = checkGameSourceBudget();
console.log(`PASS verify-world.mjs: all 5 landmarks, crawler/foot switching, terminator sweep, victory OK (${budget.fileCount} files, ${(budget.totalBytes / 1024).toFixed(1)} KiB / 160 KiB)`);
