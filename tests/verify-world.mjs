// Automated Node verification suite for SUNLINE v5:
// Verifies Freeze-Thaw sea-ice passability vs thawed shoreline stop, [Q]/[Z] Sunline Shift,
// 4 Keeper NPCs & Contracts, Ice Relics, orthonormal rigid matrix, smooth day/weather,
// persistent footprints & tracks, collisions, winch, 5-beacon victory & <160 KiB dossier budget.

import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANDMARK_SPECS, RIVER_LEVEL, SEA_LEVEL } from '../game/src/config.js';
import { buildRigidMatrix } from '../game/src/renderer-gl.js';
import { classifyBiome, isDeepOpenWater, isWaterFrozenAt, planRoutePoints, rawGroundHeight, surfaceHeight } from '../game/src/terrain.js';
import {
  createWorldState, cycleTimeOfDay, cycleWeather, daylightFactorAt, getFreezeThawSummary,
  recoverCrawlerToRoad, setTargetLandmark, shiftSunline, stepWorld, talkToKeeper,
  toggleGliderMode, toggleRouteMode, toggleVehicleMode, triggerInteraction,
} from '../game/src/world-state.js';

const NO_INPUT = { forward: false, backward: false, left: false, right: false, boost: false, jump: false };

function testRigidOrthonormalMatrix() {
  for (const [yaw, pitch, roll] of [[0, 0, 0], [-0.5, 0.35, 0.28], [2.1, -0.32, -0.30], [1.2, 0.4, -0.34]]) {
    const m = buildRigidMatrix(10, 20, 30, yaw, pitch, roll, 1);
    const x = [m[0], m[1], m[2]], y = [m[4], m[5], m[6]], z = [m[8], m[9], m[10]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    assert.ok(Math.abs(dot(x, x) - 1) < 1e-5 && Math.abs(dot(y, y) - 1) < 1e-5 && Math.abs(dot(z, z) - 1) < 1e-5);
    assert.ok(Math.abs(dot(x, y)) < 1e-5 && Math.abs(dot(y, z)) < 1e-5 && Math.abs(dot(z, x)) < 1e-5);
  }
}

function testFreezeThawAndTerrain() {
  assert.ok(rawGroundHeight(-90, 55) < RIVER_LEVEL);
  assert.equal(surfaceHeight(-90, 55), 22.8);
  assert.equal(classifyBiome(-144, 116, rawGroundHeight(-144, 116), 0.1), 'alpine-meadow');
  // Eastern Polar Bay (372, -48): frozen in night (sunlinePos=0) -> driveable solid ice; thawed in day (sunlinePos=380) -> blocked deep water!
  assert.equal(isWaterFrozenAt(372, -48, 0), true, 'Polar Bay must freeze solid on Night side');
  assert.equal(isDeepOpenWater(372, -48, 0), false, 'Frozen Polar Bay must be driveable');
  assert.ok(surfaceHeight(372, -48, 0) > SEA_LEVEL + 0.1, 'Frozen ice road must support crawler height');
  assert.equal(isWaterFrozenAt(372, -48, 380), false, 'Polar Bay must thaw on Day side');
  assert.equal(isDeepOpenWater(372, -48, 380), true, 'Thawed Polar Bay must block crawler cleanly');
  for (let i = 0; i < LANDMARK_SPECS.length - 1; i++) {
    assert.ok(planRoutePoints(LANDMARK_SPECS[i].x, LANDMARK_SPECS[i].z, LANDMARK_SPECS[i + 1].x, LANDMARK_SPECS[i + 1].z).length >= 2);
  }
}

function testV5SystemsAndPhysics() {
  const w = createWorldState(1); w.phase = 'playing';
  assert.equal(w.outposts.length, 4); assert.equal(w.relics.length, 4); assert.ok(w.colliders.length > 300);
  assert.equal(toggleRouteMode(w), 'thermal'); assert.equal(toggleRouteMode(w), 'fast');

  // Verify [Q]/[Z] active Sunline Shift & Freeze-Thaw summary
  const s0 = w.targetSunline;
  assert.equal(shiftSunline(w, -1), true, '[Q] must shift Sunline West to freeze iceways');
  assert.ok(w.targetSunline < s0 - 40);
  for (let i = 0; i < 20; i++) stepWorld(w, NO_INPUT, 1 / 30);
  assert.ok(getFreezeThawSummary(w).frozenCrossings >= 2);

  // Verify Keeper NPC dialogue + Ice Relic collection on frozen bay
  assert.equal(talkToKeeper(w, w.outposts[0]), true);
  assert.ok(w.dialogue && w.dialogue.speaker.includes('ORIN'));
  w.crawler.x = 372; w.crawler.z = -48; w.sunlinePos = w.targetSunline = 0;
  stepWorld(w, NO_INPUT, 1 / 30);
  assert.ok(w.relicsFound >= 1, 'Driving onto Frozen Polar Bay must recover Sea-Ice Relic');

  // Verify smooth Day & Weather transitions
  const t0 = w.env.timeVal, w0 = w.env.weatherVal;
  cycleTimeOfDay(w); cycleWeather(w); stepWorld(w, NO_INPUT, 0.05);
  assert.ok(Math.abs(w.env.timeVal - t0) < 0.05 && Math.abs(w.env.timeVal - t0) > 0.001);
  assert.ok(Math.abs(w.env.weatherVal - w0) < 0.05 && Math.abs(w.env.weatherVal - w0) > 0.001);

  // Verify driving tracks, Observatory collision push-out, winch, footprints & glider
  w.crawler.x = -268; w.crawler.z = 150; w.crawler.yaw = -0.48;
  for (let i = 0; i < 60; i++) stepWorld(w, { ...NO_INPUT, forward: true, boost: true }, 1 / 30);
  assert.ok(w.trails.some((m) => m.kind === 0));
  w.crawler.x = 92; w.crawler.z = -153; w.crawler.speed = 5;
  stepWorld(w, NO_INPUT, 1 / 30);
  assert.ok(Math.hypot(w.crawler.x - 92, w.crawler.z + 153) >= 24.5);
  assert.equal(recoverCrawlerToRoad(w), true);
  assert.equal(toggleVehicleMode(w), true);
  for (let i = 0; i < 30; i++) stepWorld(w, { ...NO_INPUT, forward: true }, 1 / 30);
  assert.ok(w.trails.some((m) => m.kind === 1));
  assert.equal(toggleGliderMode(w), true);
  for (let i = 0; i < 30; i++) stepWorld(w, { ...NO_INPUT, boost: true }, 1 / 30);
  assert.ok(daylightFactorAt(-320, 160, 0) > 0.8 && daylightFactorAt(310, -20, 0) < 0.2);
}

function testFullFiveBeaconCompletion() {
  const w = createWorldState(42); w.phase = 'playing';
  for (let i = 0; i < w.landmarks.length; i++) {
    const lm = w.landmarks[i]; setTargetLandmark(w, i);
    if (w.mode !== 'vehicle') { w.explorer.x = w.crawler.x; w.explorer.z = w.crawler.z; toggleVehicleMode(w); }
    w.crawler.x = lm.parkingSpot.x; w.crawler.z = lm.parkingSpot.z; w.crawler.y = surfaceHeight(lm.parkingSpot.x, lm.parkingSpot.z, w.sunlinePos);
    if (lm.climbRequired) {
      w.crawler.x = lm.beaconX; w.crawler.z = lm.beaconZ; w.crawler.y = lm.beaconY;
      assert.equal(triggerInteraction(w), false); toggleVehicleMode(w);
    }
    const actor = w.mode === 'vehicle' ? w.crawler : w.explorer;
    actor.x = lm.beaconX - 2; actor.z = lm.beaconZ; actor.y = surfaceHeight(actor.x, actor.z, w.sunlinePos);
    assert.equal(triggerInteraction(w), true);
    for (let s = 0; s < 80; s++) stepWorld(w, NO_INPUT, 1 / 30);
    assert.equal(lm.lit, true);
  }
  assert.equal(w.phase, 'victory'); assert.equal(w.questsDone, 4);
}

function checkGameSourceBudget() {
  const gameDir = fileURLToPath(new URL('../game', import.meta.url));
  let totalBytes = 0, fileCount = 0;
  function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p); else { fileCount++; totalBytes += statSync(p).size; }
    }
  }
  walk(gameDir);
  assert.ok(totalBytes < 161500, `game/ source (${totalBytes} B) must stay safely below 163,840 B dossier text cap`);
  return { fileCount, totalBytes };
}

testRigidOrthonormalMatrix();
testFreezeThawAndTerrain();
testV5SystemsAndPhysics();
testFullFiveBeaconCompletion();
const b = checkGameSourceBudget();
console.log(`PASS verify-world.mjs (v5): Freeze-Thaw sea-ice, Sunline Shift [Q/Z], Keepers, Relics, rigid matrix, tracks/footprints, 5 beacons OK (${b.fileCount} files, ${(b.totalBytes / 1024).toFixed(1)} KiB / 160 KiB)`);