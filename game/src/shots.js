// Deterministic showcase camera states for ?shot= inspection & reproducible open-world verification.

import { surfaceHeight } from './terrain.js';
import { rebuildActiveRoute } from './world-state.js';

function applyCameraOverride(world, ov) {
  world.camera.override = ov;
  world.camera.x = ov.x;
  world.camera.y = ov.y;
  world.camera.z = ov.z;
  world.camera.lookX = ov.lookX;
  world.camera.lookY = ov.lookY;
  world.camera.lookZ = ov.lookZ;
}

export function applyShotPreset(world, shotName) {
  if (!shotName) return false;

  if (shotName === 'cover') {
    // Shot 1 (Cover): Dramatic elevated vista showing the diagonal Gold-Sun / Cobalt-Night Terminator
    // slicing right across the open valley as the Brass Crawler speeds along the glowing route onto Fractured Viaduct!
    world.phase = 'playing';
    world.elapsed = 14.5;
    world.mode = 'vehicle';
    world.mapOpen = false;
    world.headlightsOn = true;
    world.thermal = 86;
    world.solar = 91;
    world.cairnsSynced = 1;
    world.cairns[0].synced = true;
    world.auroraSurge = 0.32;

    world.landmarks[0].lit = true;
    world.landmarks[0].igniteProgress = 1;
    world.landmarks[0].discovered = true;
    world.beaconsLit = 1;
    world.activeTargetLandmark = 1;

    // Cuts diagonally across foreground & Viaduct deck: left=blazing sunset gold, right & gorge=deep polar cobalt!
    world.sunlinePos = -96;

    const cx = -156;
    const cz = 91;
    const cy = surfaceHeight(cx, cz);
    world.crawler.x = cx;
    world.crawler.y = cy;
    world.crawler.z = cz;
    world.crawler.yaw = -0.50;
    world.crawler.pitch = 0.0;
    world.crawler.roll = 0.0;
    world.crawler.speed = 32;
    world.crawler.boosting = true;
    world.crawler.dishAngle = 1.1;

    world.explorer.x = cx;
    world.explorer.y = cy + 1.2;
    world.explorer.z = cz;
    world.explorer.yaw = -0.50;

    world.camera.yaw = -0.48;
    applyCameraOverride(world, {
      x: cx - 15.0,
      y: cy + 8.6,
      z: cz + 11.5,
      lookX: -84,
      lookY: 24.5,
      lookZ: 49,
    });

    rebuildActiveRoute(world);
    return true;
  }

  if (shotName === 'observatory') {
    // Shot 2 (On-Foot Close-Up): Deep cobalt polar night at Frozen Observatory summit.
    // Parked Brass Crawler beams golden light up the illuminated stairs while Explorer climbs & cranks the glowing beacon!
    world.phase = 'playing';
    world.elapsed = 42.0;
    world.mode = 'foot';
    world.mapOpen = false;
    world.headlightsOn = true;
    world.thermal = 64;
    world.solar = 76;
    world.cairnsSynced = 2;
    world.cairns[0].synced = true;
    world.cairns[1].synced = true;
    world.auroraSurge = 0.50;

    world.landmarks[0].lit = true;
    world.landmarks[1].lit = true;
    world.landmarks[0].discovered = true;
    world.landmarks[1].discovered = true;
    world.landmarks[2].discovered = true;
    world.landmarks[2].igniting = true;
    world.landmarks[2].igniteProgress = 0.78;
    world.beaconsLit = 2;
    world.activeTargetLandmark = 2;
    world.interactHint = 'IGNITING FROZEN OBSERVATORY — 78%';
    world.sunlinePos = -200;

    // Park brass crawler cleanly in the left snowfield aiming warm golden beams right across the stairs & Explorer!
    const px = 64.5;
    const pz = -139.0;
    const py = surfaceHeight(px, pz);
    world.crawler.x = px;
    world.crawler.y = py;
    world.crawler.z = pz;
    world.crawler.yaw = 0.08;
    world.crawler.pitch = 0.05;
    world.crawler.roll = 0;
    world.crawler.speed = 0;

    const lm = world.landmarks[2];
    const ex = lm.beaconX - 3.6;
    const ez = lm.beaconZ + 3.0;
    const ey = surfaceHeight(ex, ez);
    world.explorer.x = ex;
    world.explorer.y = ey;
    world.explorer.z = ez;
    world.explorer.yaw = -0.42;
    world.explorer.speed = 0;
    world.explorer.cranking = true;

    world.camera.yaw = -0.68;
    applyCameraOverride(world, {
      x: 54.0,
      y: 44.5,
      z: -109.5,
      lookX: 81.5,
      lookY: 46.8,
      lookZ: -138.0,
    });

    rebuildActiveRoute(world);
    return true;
  }

  if (shotName === 'map') {
    world.phase = 'playing';
    world.elapsed = 68.0;
    world.mode = 'vehicle';
    world.mapOpen = true;
    world.headlightsOn = true;
    world.thermal = 78;
    world.solar = 84;
    world.cairnsSynced = 3;
    world.cairns[0].synced = true;
    world.cairns[1].synced = true;
    world.cairns[2].synced = true;
    world.auroraSurge = 0.35;

    world.landmarks[0].lit = true;
    world.landmarks[1].lit = true;
    world.landmarks[2].lit = true;
    world.beaconsLit = 3;
    world.activeTargetLandmark = 3;
    world.sunlinePos = 10;

    const cx = 56;
    const cz = -16;
    const cy = surfaceHeight(cx, cz);
    world.crawler.x = cx;
    world.crawler.y = cy;
    world.crawler.z = cz;
    world.crawler.yaw = 1.25;
    world.crawler.speed = 18;
    world.explorer.x = cx;
    world.explorer.y = cy + 1.2;
    world.explorer.z = cz;

    world.camera.yaw = 1.1;
    applyCameraOverride(world, {
      x: cx - 18,
      y: cy + 14,
      z: cz - 14,
      lookX: 115,
      lookY: 20,
      lookZ: 120,
    });

    rebuildActiveRoute(world);
    return true;
  }

  if (shotName === 'victory') {
    // Shot 4 (Victory Climax): Wide epic cliff panorama of the Coastal Radio Lighthouse blasting its golden pillar
    // and sweeping Fresnel rays into the deep polar night sky, reflecting vivid emerald & violet Polar Aurora!
    world.phase = 'victory';
    world.elapsed = 116.4;
    world.mode = 'foot';
    world.mapOpen = false;
    world.headlightsOn = true;
    world.thermal = 100;
    world.solar = 100;
    world.cairnsSynced = 4;
    world.ventsFound = 4;
    world.distanceTraveled = 1840;
    world.auroraSurge = 1.0;

    for (const lm of world.landmarks) {
      lm.lit = true;
      lm.igniteProgress = 1;
      lm.discovered = true;
    }
    world.beaconsLit = 5;
    world.activeTargetLandmark = 4;
    world.sunlinePos = -240;

    const cx = 286;
    const cz = 5;
    const cy = surfaceHeight(cx, cz);
    world.crawler.x = cx;
    world.crawler.y = cy;
    world.crawler.z = cz;
    world.crawler.yaw = -0.42;
    world.crawler.pitch = 0.04;
    world.crawler.speed = 0;

    const ex = 302;
    const ez = -6;
    const ey = surfaceHeight(ex, ez);
    world.explorer.x = ex;
    world.explorer.y = ey;
    world.explorer.z = ez;
    world.explorer.yaw = -0.28;
    world.explorer.cranking = false;

    world.camera.yaw = -0.52;
    applyCameraOverride(world, {
      x: 247,
      y: 48.0,
      z: 27,
      lookX: 325,
      lookY: 60.5,
      lookZ: -19,
    });

    rebuildActiveRoute(world);
    return true;
  }

  return false;
}
