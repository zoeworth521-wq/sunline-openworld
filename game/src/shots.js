// Deterministic showcase camera states for SUNLINE v3 (cover, observatory, map, victory).
import { surfaceHeight } from './terrain.js';
import { rebuildActiveRoute } from './world-state.js';

function applyCameraOverride(world, ov) {
  world.camera.override = ov;
  Object.assign(world.camera, { x: ov.x, y: ov.y, z: ov.z, lookX: ov.lookX, lookY: ov.lookY, lookZ: ov.lookZ });
}

export function applyShotPreset(world, shotName) {
  if (!shotName) return false;
  if (shotName === 'cover') {
    Object.assign(world, {
      phase: 'playing', elapsed: 14.5, mode: 'vehicle', routeMode: 'fast', mapOpen: false, headlightsOn: true,
      thermal: 88, solar: 92, outpostsFound: 2, cairnsSynced: 1, ventsFound: 1, auroraSurge: 0.36,
      beaconsLit: 1, activeTargetLandmark: 1, sunlinePos: -94,
    });
    world.cairns[0].synced = true; world.outposts[1].discovered = true;
    Object.assign(world.landmarks[0], { lit: true, igniteProgress: 1, discovered: true });
    // Stage Helios I airship floating majestically in the twilight-to-golden valley sky & Supply Convoy ahead!
    Object.assign(world.wildlife.airships[0], { x: -42, y: 54, z: 2, yaw: -0.58 });
    Object.assign(world.wildlife.convoy, { x: -48, y: surfaceHeight(-48, 32), z: 32, yaw: -0.50 });
    const cx = -156, cz = 91, cy = surfaceHeight(cx, cz);
    Object.assign(world.crawler, { x: cx, y: cy, z: cz, yaw: -0.50, pitch: 0, roll: 0, speed: 34, boosting: true, dishAngle: 1.1 });
    Object.assign(world.explorer, { x: cx, y: cy + 1.2, z: cz, yaw: -0.50 });
    world.camera.yaw = -0.46;
    applyCameraOverride(world, { x: cx - 18.0, y: cy + 10.8, z: cz + 14.0, lookX: -82, lookY: 23.5, lookZ: 47 });
    rebuildActiveRoute(world);
    return true;
  }
  if (shotName === 'observatory') {
    Object.assign(world, {
      phase: 'playing', elapsed: 42.0, mode: 'foot', routeMode: 'fast', mapOpen: false, headlightsOn: true,
      thermal: 70, solar: 78, outpostsFound: 3, cairnsSynced: 2, ventsFound: 2, auroraSurge: 0.56,
      beaconsLit: 2, activeTargetLandmark: 2, interactHint: 'IGNITING FROZEN OBSERVATORY — 78%', sunlinePos: -200,
    });
    world.cairns[0].synced = true; world.cairns[1].synced = true;
    world.outposts[1].discovered = true; world.outposts[2].discovered = true;
    world.landmarks[0].lit = true; world.landmarks[1].lit = true;
    world.landmarks[0].discovered = true; world.landmarks[1].discovered = true; world.landmarks[2].discovered = true;
    world.landmarks[2].igniting = true; world.landmarks[2].igniteProgress = 0.78;
    Object.assign(world.wildlife.airships[1], { x: 132, y: 74, z: -176, yaw: 0.4 });
    const px = 67.5, pz = -134.5, py = surfaceHeight(px, pz), lm = world.landmarks[2];
    Object.assign(world.crawler, { x: px, y: py, z: pz, yaw: -0.05, pitch: 0.04, roll: 0, speed: 0 });
    Object.assign(world.explorer, { x: lm.beaconX - 3.0, y: surfaceHeight(lm.beaconX, lm.beaconZ) + 0.85, z: lm.beaconZ + 4.0, yaw: -0.55, speed: 0, bank: 0, cranking: true });
    world.camera.yaw = -0.68;
    applyCameraOverride(world, { x: 48.0, y: 46.2, z: -101.0, lookX: 82.0, lookY: 48.8, lookZ: -140.0 });
    rebuildActiveRoute(world);
    return true;
  }
  if (shotName === 'map') {
    Object.assign(world, {
      phase: 'playing', elapsed: 68.0, mode: 'vehicle', routeMode: 'thermal', mapOpen: true, headlightsOn: true,
      thermal: 82, solar: 86, outpostsFound: 3, cairnsSynced: 3, ventsFound: 3, auroraSurge: 0.35,
      beaconsLit: 3, activeTargetLandmark: 3, sunlinePos: 10,
    });
    for (let i = 0; i < 3; i++) { world.cairns[i].synced = true; world.landmarks[i].lit = true; }
    world.outposts[1].discovered = true; world.outposts[2].discovered = true;
    const cx = 56, cz = -16, cy = surfaceHeight(cx, cz);
    Object.assign(world.crawler, { x: cx, y: cy, z: cz, yaw: 1.25, speed: 18 });
    Object.assign(world.explorer, { x: cx, y: cy + 1.2, z: cz });
    world.camera.yaw = 1.1;
    applyCameraOverride(world, { x: cx - 18, y: cy + 14, z: cz - 14, lookX: 115, lookY: 20, lookZ: 120 });
    rebuildActiveRoute(world);
    return true;
  }
  if (shotName === 'victory') {
    Object.assign(world, {
      phase: 'victory', elapsed: 116.4, mode: 'glider', routeMode: 'fast', mapOpen: false, headlightsOn: true,
      thermal: 100, solar: 100, outpostsFound: 4, cairnsSynced: 4, ventsFound: 4, distanceTraveled: 2140,
      auroraSurge: 1.0, beaconsLit: 5, activeTargetLandmark: 4, sunlinePos: -240,
    });
    for (const lm of world.landmarks) { lm.lit = true; lm.igniteProgress = 1; lm.discovered = true; }
    for (const op of world.outposts) op.discovered = true;
    Object.assign(world.wildlife.airships[2], { x: 326, y: 80, z: -96, yaw: -0.4 });
    const cx = 286, cz = 4, cy = surfaceHeight(cx, cz);
    Object.assign(world.crawler, { x: cx, y: cy, z: cz, yaw: -0.42, pitch: 0.04, speed: 0 });
    Object.assign(world.explorer, { x: 273, y: 56.8, z: 13.0, yaw: -0.56, pitch: 0.08, bank: -0.26, speed: 30, grounded: false, cranking: false });
    world.camera.yaw = -0.56;
    applyCameraOverride(world, { x: 244, y: 54.0, z: 33, lookX: 326, lookY: 67.5, lookZ: -20 });
    rebuildActiveRoute(world);
    return true;
  }
  return false;
}
